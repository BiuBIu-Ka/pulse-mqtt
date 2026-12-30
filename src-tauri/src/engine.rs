use rumqttc::{self as mqtt, v5, Transport};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{HashMap, VecDeque},
    sync::{Arc, Mutex},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, State};

pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
#[derive(Clone, Deserialize)]
pub struct Profile {
    id: String,
    host: String,
    port: u16,
    protocol: String,
    path: String,
    version: String,
    client: String,
    user: String,
    password: String,
    subs: Vec<Sub>,
}
#[derive(Clone, Deserialize)]
struct Sub {
    topic: String,
    qos: u8,
}
#[derive(Clone, Deserialize, Serialize)]
pub struct Message {
    topic: String,
    qos: u8,
    retain: bool,
    body: String,
    format: String,
}
impl Message {
    fn bytes(&self) -> Result<Vec<u8>, String> {
        if self.topic.is_empty()
            || self.topic.contains(['+', '#', '\0'])
            || self.topic.len() > 65535
            || self.qos > 2
        {
            return Err("无效的发布主题或 QoS".into());
        }
        match self.format.as_str() {
            "HEX" => hex::decode(self.body.split_whitespace().collect::<String>())
                .map_err(|_| "请输入完整的十六进制字节".into()),
            "JSON" => serde_json::from_str::<Value>(&self.body)
                .map(|_| self.body.as_bytes().to_vec())
                .map_err(|e| e.to_string()),
            _ => Ok(self.body.as_bytes().to_vec()),
        }
    }
}
enum Client {
    V4(mqtt::AsyncClient),
    V5(v5::AsyncClient),
}
macro_rules! dispatch {
    ($c:expr,$q:expr,$cl:ident,$qos:ident,$body:expr) => {{
        let i = usize::from($q);
        if i > 2 {
            return Err("QoS 超出范围".into());
        }
        match $c {
            Client::V4($cl) => {
                use mqtt::QoS::*;
                let $qos = [AtMostOnce, AtLeastOnce, ExactlyOnce][i];
                $body.map_err(|e| e.to_string())
            }
            Client::V5($cl) => {
                use v5::mqttbytes::QoS::*;
                let $qos = [AtMostOnce, AtLeastOnce, ExactlyOnce][i];
                $body.map_err(|e| e.to_string())
            }
        }
    }};
}
impl Client {
    fn send(&self, m: &Message) -> Result<(), String> {
        let data = m.bytes()?;
        dispatch!(
            self,
            m.qos,
            c,
            q,
            c.try_publish(m.topic.clone(), q, m.retain, data)
        )
    }
    fn subscribe(&self, t: &str, qos: u8, remove: bool) -> Result<(), String> {
        dispatch!(
            self,
            qos,
            c,
            q,
            if remove {
                c.try_unsubscribe(t)
            } else {
                c.try_subscribe(t, q)
            }
        )
    }
}
struct Session {
    client: Option<Client>,
    worker: tokio::task::JoinHandle<()>,
    subs: Vec<Sub>,
    generation: u64,
}
#[derive(Default)]
struct Data {
    feed: Feed,
    sessions: HashMap<String, Session>,
    jobs: HashMap<String, Job>,
    seq: u64,
    last: u64,
}
#[derive(Clone, Default)]
pub struct Engine(Arc<Mutex<Data>>, Arc<tokio::sync::Notify>);
#[derive(Clone, Serialize, Deserialize)]
pub struct Job {
    #[serde(default)]
    last_sent: u64,
    #[serde(default)]
    failures: u64,
    #[serde(default)]
    bytes_sent: u64,
    id: String,
    target: String,
    message: Message,
    interval: u64,
    limit: u64,
    at: u64,
    #[serde(default)]
    sent: u64,
    #[serde(default)]
    next: u64,
    #[serde(default)]
    reason: String,
}
impl Job {
    fn start(&mut self, time: u64) -> Result<(), String> {
        self.message.bytes()?;
        if self.limit != 0 && self.sent >= self.limit {
            return Err("任务已完成".into());
        }
        if self.interval == 0 && self.at <= time {
            return Err("指定时间已过，请重新创建任务".into());
        }
        self.next = if self.at > time {
            self.at
        } else {
            time.saturating_add(self.interval)
        };
        self.reason.clear();
        Ok(())
    }
    fn advance(&mut self, time: u64) {
        self.last_sent = time;
        self.sent += 1;
        if self.interval == 0 || self.limit > 0 && self.sent >= self.limit {
            self.reason = "已完成".into()
        } else {
            self.next = time.saturating_add(self.interval)
        }
    }
}
fn interrupted(last: u64, time: u64) -> bool {
    last != 0 && (time < last || time - last > 1500)
}
impl Data {
    fn pause(&mut self, app: &AppHandle, target: Option<&str>, reason: &str) {
        for j in self
            .jobs
            .values_mut()
            .filter(|j| j.reason.is_empty() && target.is_none_or(|t| t == j.target))
        {
            j.reason = reason.into();
            let _ = app.emit("job", &*j);
        }
    }
    fn tick(&mut self, app: &AppHandle, time: u64) {
        if interrupted(self.last, time) {
            self.pause(app, None, "系统休眠或时钟中断")
        }
        self.last = time;
        for j in self
            .jobs
            .values_mut()
            .filter(|j| j.reason.is_empty() && j.next <= time)
        {
            let result = self
                .sessions
                .get(&j.target)
                .and_then(|s| s.client.as_ref())
                .ok_or_else(|| "连接已断开".to_string())
                .and_then(|c| c.send(&j.message));
            match result {
                Ok(()) => {
                    j.advance(time);
                    j.bytes_sent += if j.message.format == "HEX" {
                        j.message
                            .body
                            .bytes()
                            .filter(|b| !b.is_ascii_whitespace())
                            .count() as u64
                            / 2
                    } else {
                        j.message.body.len() as u64
                    };
                    self.feed.push(&j.target, Source::Timed, &j.message);
                }
                Err(e) => {
                    j.failures += 1;
                    j.reason = e
                }
            }
            if !j.reason.is_empty() {
                let _ = app.emit("job", &*j);
            }
        }
    }
}
enum Source {
    Incoming,
    Manual,
    Timed,
}
#[derive(Serialize)]
struct Packet {
    id: String,
    dir: &'static str,
    time: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    timed: Option<bool>,
    msg: Message,
    size: usize,
}
#[derive(Default)]
struct Counts {
    received: u64,
    sent: u64,
}
#[derive(Default)]
struct Feed {
    packets: VecDeque<Packet>,
    traffic: HashMap<String, Counts>,
    size: usize,
    skipped: u64,
}
impl Feed {
    fn push(&mut self, id: &str, source: Source, m: &Message) {
        // Count messages independently of the bounded display queue.
        let counts = match self.traffic.get_mut(id) {
            Some(counts) => counts,
            None => self.traffic.entry(id.to_owned()).or_default(),
        };
        let dir = match source {
            Source::Incoming => {
                counts.received += 1;
                "收"
            }
            Source::Manual | Source::Timed => {
                counts.sent += 1;
                "发"
            }
        };
        let bytes = m.body.len() + m.topic.len() + id.len() + 128;
        const MAX: usize = 2 * 1024 * 1024;
        if bytes > MAX {
            self.skipped += 1;
            return;
        }
        while self.packets.len() >= 512 || self.size + bytes > MAX {
            if let Some(v) = self.packets.pop_front() {
                self.size -= v.size;
                self.skipped += 1;
            }
        }
        self.size += bytes;
        self.packets.push_back(Packet {
            id: id.to_owned(),
            dir,
            time: now(),
            timed: matches!(source, Source::Timed).then_some(true),
            msg: m.clone(),
            size: bytes,
        });
    }
    fn into_batch(self, progress: Vec<Value>) -> Batch {
        let traffic = self.traffic.into_iter().map(|(id, counts)| {
            json!({ "id": id, "received": counts.received, "sent": counts.sent })
        }).collect();
        Batch {
            packets: self.packets,
            skipped: self.skipped,
            progress,
            traffic,
        }
    }
}
#[derive(Serialize)]
pub struct Batch {
    packets: VecDeque<Packet>,
    skipped: u64,
    progress: Vec<Value>,
    traffic: Vec<Value>,
}
#[tauri::command]
pub fn drain(e: State<Engine>) -> Batch {
    let mut d = e.0.lock().unwrap();
    let feed = std::mem::take(&mut d.feed);
    let progress = d
        .jobs
        .values()
        .filter(|j| j.reason.is_empty())
        .map(|j| {
            json!({
                "id": j.id, "last_sent": j.last_sent, "sent": j.sent,
                "next": j.next, "bytes_sent": j.bytes_sent
            })
        })
        .collect();
    drop(d);
    feed.into_batch(progress)
}
pub fn run_clock(app: AppHandle, e: Engine) {
    tauri::async_runtime::spawn(async move {
        loop {
            let wait = {
                let mut d = e.0.lock().unwrap();
                let time = now();
                d.tick(&app, time);
                d.jobs
                    .values()
                    .filter(|j| j.reason.is_empty())
                    .map(|j| j.next.saturating_sub(time))
                    .min()
                    .unwrap_or(250)
                    .clamp(1, 250)
            };
            tokio::select! {
            _ = tokio::time::sleep(Duration::from_millis(wait)) => (),
            _ = e.1.notified() => (),
            }
        }
    });
}
pub fn pause_all(app: &AppHandle, e: &Engine) {
    e.0.lock().unwrap().pause(app, None, "已全部暂停")
}
#[tauri::command]
pub fn task(app: AppHandle, e: State<Engine>, action: String, mut job: Job) -> Result<(), String> {
    let mut d = e.0.lock().unwrap();
    if action == "remove" {
        d.jobs.remove(&job.id);
        return Ok(());
    }
    if action == "pause" {
        if let Some(j) = d.jobs.get_mut(&job.id) {
            j.reason = "手动暂停".into();
            let _ = app.emit("job", &*j);
        }
        return Ok(());
    }
    if let Some(old) = d.jobs.get(&job.id) {
        job = old.clone()
    }
    if d.sessions
        .get(&job.target)
        .and_then(|s| s.client.as_ref())
        .is_none()
    {
        return Err("请先连接目标服务器".into());
    }
    job.start(now())?;
    let _ = app.emit("job", &job);
    d.jobs.insert(job.id.clone(), job);
    e.1.notify_one();
    Ok(())
}
#[tauri::command]
pub fn publish(e: State<Engine>, id: String, message: Message) -> Result<(), String> {
    let mut d = e.0.lock().unwrap();
    let c = d
        .sessions
        .get(&id)
        .and_then(|s| s.client.as_ref())
        .ok_or("未连接")?;
    c.send(&message)?;
    d.feed.push(&id, Source::Manual, &message);
    Ok(())
}
#[tauri::command]
pub fn subscription(
    e: State<Engine>,
    id: String,
    topic: String,
    qos: u8,
    remove: bool,
) -> Result<(), String> {
    if topic.is_empty() || !mqtt::valid_filter(&topic) || topic.contains('\0') {
        return Err("主题过滤器无效".into());
    }
    let mut d = e.0.lock().unwrap();
    let s = d.sessions.get_mut(&id).ok_or("未连接")?;
    s.client
        .as_ref()
        .ok_or("未连接")?
        .subscribe(&topic, qos, remove)?;
    s.subs.retain(|sub| sub.topic != topic);
    if !remove {
        s.subs.push(Sub { topic, qos })
    }
    Ok(())
}
#[tauri::command]
pub fn disconnect(app: AppHandle, e: State<Engine>, id: String) {
    let mut d = e.0.lock().unwrap();
    if let Some(s) = d.sessions.remove(&id) {
        s.worker.abort()
    }
    d.pause(&app, Some(&id), "连接已断开");
}
#[tauri::command]
pub async fn connect(app: AppHandle, e: State<'_, Engine>, profile: Profile) -> Result<(), String> {
    let p = profile;
    let id = p.id.clone();
    let engine = e.inner().clone();
    if p.host.is_empty() || p.port == 0 || p.client.is_empty() || p.host.contains(['/', '@', ' ']) {
        return Err("请检查主机、端口和客户端 ID".into());
    }
    let addr = if p.protocol == "ws" || p.protocol == "wss" {
        let a = format!(
            "{}://{}:{}/{}",
            p.protocol,
            p.host,
            p.port,
            p.path.trim_start_matches('/')
        );
        url::Url::parse(&a).map_err(|e| e.to_string())?;
        a
    } else {
        p.host.clone()
    };
    let mut d = e.0.lock().unwrap();
    if d.sessions.contains_key(&id) {
        return Err("连接已存在".into());
    }
    d.seq += 1;
    let generation = d.seq;
    let worker = tokio::spawn(async move {
        loop {
            macro_rules! pump {
 ($api:ident,$variant:ident,$success:path)=>{{
 use $api::{AsyncClient,MqttOptions,Event,Incoming};
 let mut opts=MqttOptions::new(p.client.clone(),addr.clone(),p.port);
 opts.set_transport(match p.protocol.as_str(){"tls"=>Transport::tls_with_default_config(),"wss"=>Transport::wss_with_default_config(),"ws"=>Transport::ws(),_=>Transport::tcp()});
 if !p.user.is_empty(){opts.set_credentials(p.user.clone(),p.password.clone());}
 let (client,mut events)=AsyncClient::new(opts,256);
 loop{
 match events.poll().await{
 Ok(Event::Incoming(Incoming::ConnAck(_)))=>{
 let mut data=engine.0.lock().unwrap();let Some(s)=data.sessions.get_mut(&p.id).filter(|s|s.generation==generation)else{return};
 let c=Client::$variant(client.clone());
 for sub in &s.subs{if let Err(err)=c.subscribe(&sub.topic,sub.qos,false){let _=app.emit("notice",err);}}
 s.client=Some(c);let _=app.emit("status",json!({"id":p.id,"online":true}));
 },
 Ok(Event::Incoming(Incoming::Publish(m)))=>{
 let topic=String::from_utf8_lossy(m.topic.as_ref());
 let (format,body)=match std::str::from_utf8(&m.payload){Ok(t) if !t.contains('\0')=>(if serde_json::from_str::<Value>(t).is_ok(){"JSON"}else{"Text"},t.to_owned()),_=>("HEX",hex::encode(&m.payload))};
 engine.0.lock().unwrap().feed.push(&p.id,Source::Incoming,&Message{topic:topic.into_owned(),body,format:format.into(),qos:m.qos as u8,retain:m.retain});
 },
 Ok(Event::Incoming(Incoming::SubAck(ack)))=>{
 for code in ack.return_codes {
 if !matches!(code,$success(_)){let _=app.emit("notice",format!("订阅被服务器拒绝：{code:?}"));}
 }
 },
 Ok(_)=>{},Err(err)=>break err.to_string()
 }
 }
 }}
 }
            let error = if p.version == "5.0" {
                pump!(v5, V5, v5::mqttbytes::v5::SubscribeReasonCode::Success)
            } else {
                pump!(mqtt, V4, mqtt::SubscribeReasonCode::Success)
            };
            {
                let mut data = engine.0.lock().unwrap();
                let Some(s) = data
                    .sessions
                    .get_mut(&p.id)
                    .filter(|s| s.generation == generation)
                else {
                    return;
                };
                s.client = None;
                data.pause(&app, Some(&p.id), "连接已断开");
                let _ = app.emit("status", json!({"id":p.id,"online":false,"error":error}));
            }
            tokio::time::sleep(Duration::from_secs(4)).await;
        }
    });
    d.sessions.insert(
        id,
        Session {
            client: None,
            worker,
            subs: p.subs,
            generation,
        },
    );
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sleep_and_clock_jumps() {
        assert!(!interrupted(0, 10000));
        assert!(!interrupted(100, 350));
        assert!(interrupted(350, 10000));
        assert!(interrupted(400, 300));
    }
    fn job() -> Job {
        serde_json::from_value(json!({
 "id":"timer","target":"a","message":{"topic":"test/1","body":"01 ff","format":"HEX","qos":1,"retain":false},
 "interval":100,"limit":2,"at":0
 })).unwrap()
    }
    #[test]
    fn bounded_feed_keeps_recent_rows() {
        let mut f = Feed::default();
        let mut m = job().message;
        for n in 0..10000 {
            m.body = n.to_string();
            f.push("x", Source::Manual, &m)
        }
        assert_eq!(f.skipped, 9488);
        assert_eq!(f.packets.len(), 512);
        assert_eq!(f.packets.back().unwrap().msg.body, "9999");
        assert_eq!(f.traffic["x"].sent, 10000);
        m.body = "x".repeat(1024 * 1024);
        f.push("x", Source::Manual, &m);
        f.push("x", Source::Manual, &m);
        assert_eq!(f.packets.len(), 1);
        assert_eq!(f.traffic["x"].sent, 10002);
    }
    #[test]
    fn traffic_is_per_connection_and_clears_with_each_drain() {
        let mut f = Feed::default();
        let mut m = job().message;
        f.push("a", Source::Manual, &m);
        f.push("a", Source::Timed, &m);
        f.push("a", Source::Incoming, &m);
        m.body = "x".repeat(2 * 1024 * 1024);
        f.push("b", Source::Incoming, &m);
        let batch = std::mem::take(&mut f).into_batch(vec![]);
        assert_eq!(batch.skipped, 1);
        assert_eq!(batch.traffic.len(), 2);
        assert!(batch
            .traffic
            .contains(&json!({"id":"a","received":1,"sent":2})));
        assert!(batch
            .traffic
            .contains(&json!({"id":"b","received":1,"sent":0})));
        let data = serde_json::to_value(batch).unwrap();
        let rows = data["packets"].as_array().unwrap();
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[0]["dir"], "发");
        assert_eq!(rows[1]["dir"], "发");
        assert_eq!(rows[2]["dir"], "收");
        assert!(rows[0].get("timed").is_none());
        assert_eq!(rows[1]["timed"], true);
        assert!(rows[2].get("timed").is_none());
        let empty = f.into_batch(vec![]);
        assert!(empty.traffic.is_empty());
        assert!(empty.packets.is_empty());
        assert_eq!(empty.skipped, 0);
    }
    #[test]
    fn restart_skips_backlog() {
        let mut j = job();
        j.start(10).unwrap();
        assert_eq!(j.next, 110);
        j.advance(110);
        j.reason = "断开".into();
        j.start(5000).unwrap();
        assert_eq!(j.next, 5100);
        j.advance(5100);
        assert_eq!(j.sent, 2);
        assert!(j.start(6000).is_err());
    }
    #[test]
    fn missed_once_is_rejected() {
        let mut j = job();
        j.interval = 0;
        j.at = 300;
        j.start(100).unwrap();
        assert_eq!(j.next, 300);
        assert!(j.start(301).is_err())
    }
    #[test]
    fn payload_validation() {
        let mut m = job().message;
        assert_eq!(m.bytes().unwrap(), vec![1, 255]);
        m.body = "ff0".into();
        assert!(m.bytes().is_err());
        m.format = "JSON".into();
        assert!(m.bytes().is_err());
        m.body = "{}".into();
        m.topic = "devices/+".into();
        assert!(m.bytes().is_err())
    }
}
