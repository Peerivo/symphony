#!/usr/bin/env python3
import json,os,subprocess
from pathlib import Path
# Owner decision 2026-12-25: Symphony collects autonomously; Telegram samples are disabled.
# Guard before reading state, creating a receipt, or invoking the shared router.
print(json.dumps({"notification": "DISABLED_BY_OWNER"}))
raise SystemExit(0)

root=Path(os.environ.get("SYMPHONY_WORKER_STATE","/var/lib/peerivo/symphony-worker"))
r=json.loads((root/"last-run.json").read_text())
marker=root/("notify-"+r["id"]+".json")
if marker.exists():raise SystemExit(0)
samples=r["samples"]
if not samples:raise SystemExit(0)
# Select representative entries across the completed run rather than the first ten only.
n=min(10,len(samples))
selected=[samples[i*(len(samples)-1)//max(1,n-1)] for i in range(n)]
lines=[f"{i+1}. {s['title']}\n{s['text']}\n{s['url']}"+("\n"+", ".join(s.get("references",[])) if s.get("references") else "") for i,s in enumerate(selected)]
chunks=[];current=f"Цикл {r['id']}: толкования +{r['summaryAdded']}, вопросы +{r['questionAdded']}. {r['status']}. Черновики, требуют проверки.\n"
for line in lines:
    if len((current+"\n"+line).encode("utf-16-le"))//2>2300:chunks.append(current.strip());current=""
    current+="\n"+line
if current.strip():chunks.append(current.strip())
# Claim before sending: no automatic retry after ambiguous delivery.
with marker.open("x") as f:json.dump({"status":"ATTEMPTED","parts":len(chunks)},f)
receipts=[]
for i,body in enumerate(chunks):
    event={"version":1,"service_id":"svc-symphony","request_id":f"corpus-{r['id']}-{i}","object_id":f"corpus-{r['id']}","revision":f"part-{i}","title":f"Симфония · контроль качества {i+1}/{len(chunks)}","body":body,"actions":[],"ttl_seconds":86400}
    p=subprocess.run(["/usr/local/sbin/peerivo-notify-owner","send","svc-symphony"],input=json.dumps(event,ensure_ascii=False),encoding="utf8",capture_output=True,timeout=35)
    receipts.append({"part":i,"exit":p.returncode,"receipt":p.stdout[:500] if p.returncode==0 else None})
    if p.returncode:break
marker.write_text(json.dumps({"status":"SENT" if len(receipts)==len(chunks) and all(x["exit"]==0 for x in receipts) else "FAILED_OR_PARTIAL","receipts":receipts},ensure_ascii=False))
print(json.dumps({"notification":json.loads(marker.read_text())["status"],"samples":n,"parts":len(chunks)}))
