"""Loopback-only retrieval. Never return visitor text, queued questions, or private answers."""
from encoder import *
from questions import key
import passages
from http.server import BaseHTTPRequestHandler, HTTPServer

def top(scores,n):
    limit=min(n,len(scores))
    ids=np.argpartition(-scores,limit-1)[:limit]
    return sorted(ids,key=lambda i:(-scores[i],i))

class Search:
    def __init__(self):
        self.ids,self.idf,self.matrix=passages.read()
        self.nav=passages.model()
        self.encoder=Encoder()
        self.modified=None
        self.extra=None
        missing=[self.ids[i] for i in np.flatnonzero(~self.matrix[:31169].any(axis=1))]
        self.rare,self.rv=load("rare") if missing else ([],None)
        if missing!=self.rare:raise ValueError("verse coverage")
        self.refresh()

    def refresh(self):
        stamp=(ROOT/"questions.npz").stat().st_mtime_ns
        if stamp!=self.modified:
            self.questions,self.qv=load("questions")
            self.modified=stamp
        if self.extra is None and (ROOT/"scripture.npz").exists():
            ids,v=load("scripture")
            if ids!=self.ids[:31169]:raise ValueError("verse order")
            self.extra=v

    def search(self,q):
        self.refresh()
        e=self.encoder.encode(["query: "+q])[0]
        scores=self.qv@e
        candidates=[]
        for i in top(scores,5):
            item=self.questions[i]
            candidates.append(dict(score=float(scores[i]),exact=key(q)==item["key"],
                                   editorial=item.get("editorial"),refs=item.get("refs",[])))
        v=passages.encode(q,self.nav.get,self.idf)
        scores=self.matrix@v
        def hits(values,offset=0):
            return [[self.ids[i+offset],round(float(values[i]),5)] for i in top(values,12)]
        contextual=[]
        if self.extra is not None:
            contextual=hits(self.extra@e)
        elif self.rv is not None:
            # Proper names and archaic vocabulary need independent support.
            rs=self.rv@e
            contextual=[[self.rare[i],round(float(rs[i]),5)] for i in top(rs,3) if rs[i]>=.92]
        return dict(questions=candidates,verses=hits(scores[:31169]),fathers=hits(scores[31169:],31169),
                    contextual=contextual)

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):pass
    def setup(self):
        super().setup()
        self.connection.settimeout(3)
    def respond(self,result):
        data=json.dumps(result).encode()
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path!="/health":return self.send_error(404)
        self.respond(dict(verses=31169,sections=len(set(index.ids[31169:])),windows=len(index.ids)-31169,rare=len(index.rare),questions=len(index.questions),contextual=index.extra is not None))
    def do_POST(self):
        if self.path!="/rank" or self.headers.get("Content-Type")!="application/json" or self.headers.get("Origin"):
            return self.send_error(403)
        try:
            n=int(self.headers["Content-Length"])
            if not 0<n<=4096:raise ValueError()
            q=json.loads(self.rfile.read(n))["q"]
            if not isinstance(q,str) or not 1<=len(q)<=300:raise ValueError()
            self.respond(index.search(q))
        except (ValueError,TypeError,KeyError):self.send_error(400)
        except (BrokenPipeError,ConnectionResetError):pass
        except Exception:self.send_error(503)
if __name__=="__main__":
    index=Search()
    HTTPServer(("127.0.0.1",3567),Handler).serve_forever()
