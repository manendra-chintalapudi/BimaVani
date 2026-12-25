import base64, io, time, unittest, wave
from unittest.mock import patch
from fastapi.testclient import TestClient
from docx import Document
import server

client=TestClient(server.app,headers={"x-bimavani":"1"})
def upload(name,raw):
    return client.post("/api/upload",files={"file":(name,raw)})
def ask(question,docs,**opts):
    return client.post("/api/chat",json={"question":question,"documents":docs,**opts})

class AppTests(unittest.TestCase):
    def setUp(self):
        server.uploads.clear()
        self.key=patch.object(server,"KEY","")
        self.key.start()
        self.addCleanup(self.key.stop)

    def test_catalog(self):
        if not server.library: self.skipTest("Catalog optional in source-only checkouts")
        self.assertEqual(len(server.library),60)
        self.assertEqual(sum(len(d['pages']) for d in server.library.values()),2043)
        for doc in server.library.values():
            self.assertTrue(doc['url'].startswith('https://'))
            self.assertTrue(any(p.strip() for p in doc['pages']))
        ids=list(server.library)[:2]
        r=ask("waiting period for pre-existing diseases",ids).json()
        self.assertEqual({s["name"] for s in r["sources"]},{server.library[k]["name"] for k in ids})
        for row in r["sources"]:
            self.assertGreater(row["page"],0)

    def test_documents(self):
        doc=Document()
        doc.add_paragraph("Fictional benefits")
        doc.add_table(1,1).cell(0,0).text="A fictional deductible of fifty."
        buf=io.BytesIO()
        doc.save(buf)
        uid=upload("sample.docx",buf.getvalue()).json()["id"]
        self.assertIn("fifty",ask("deductible",[uid]).json()["sources"][0]["text"])
        self.assertEqual(ask("spaceship",[uid]).json()["sources"],[])
        client.delete("/api/upload/"+uid)
        self.assertEqual(ask("deductible",[uid]).status_code,410)
        for name,raw in [("wrong.pdf",b"hello"),("bad.docx",b"bad"),("note.txt",b""),("a.exe",b"exe")]:
            self.assertEqual(upload(name,raw).status_code,422)

    def test_expiry_and_limits(self):
        uid=upload("note.txt",b"Sample exclusion").json()["id"]
        with patch.object(server.time,"monotonic",return_value=time.monotonic()+3700):
            server.expire()
        self.assertNotIn(uid,server.uploads)
        self.assertEqual(ask("question",["a"]*5).status_code,422)
        self.assertEqual(ask("question",[],language="xx").status_code,422)
        self.assertEqual(client.post("/api/chat",headers={"origin":"https://example.org"}).status_code,403)

    @patch.object(server,"sarvam")
    def test_grounding(self,request):
        server.KEY="unit-test"
        uid=upload("fiction.txt",b"Fictional policy has a waiting period of ninety days.").json()["id"]
        def answer(text):
            request.return_value={"choices":[{"message":{"content":text}}]}
            return ask("waiting period",[uid]).json()
        self.assertFalse(answer("Ninety days [1].")["local"])
        self.assertTrue(answer("Unverified [99].")["local"])
        self.assertTrue(answer("No sources here.")["local"])
        calls=request.call_count
        self.assertTrue(ask("waiting period",[uid],local=True).json()["local"])
        self.assertEqual(request.call_count,calls)

    @patch.object(server,"sarvam")
    def test_voice(self,post):
        server.KEY="unit-test"
        buf=io.BytesIO()
        with wave.open(buf,"wb") as f:
            f.setparams((1,2,16000,0,"NONE","raw")); f.writeframes(bytes(640))
        post.return_value={"audios":[base64.b64encode(buf.getvalue()).decode()]}
        r=client.post("/api/speak",json={"language":"te-IN","text":"నమస్కారం"})
        self.assertEqual(r.content,buf.getvalue())
        self.assertEqual(post.call_args.kwargs["json"]["language_code"],"te-IN")
        post.return_value={"transcript":"నమస్కారం"}
        r=client.post("/api/transcribe",files={"file":("speech.wav",buf.getvalue(),"audio/wav")},data={"lang":"te-IN"})
        self.assertEqual(r.json()["text"],"నమస్కారం")

if __name__=="__main__": unittest.main()
