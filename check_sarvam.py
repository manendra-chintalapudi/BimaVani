"""Explicit, optional live API check using synthetic text and speech. Uses credits."""
from getpass import getpass
from fastapi.testclient import TestClient
import server

def check():
    if not server.KEY:
        server.KEY=getpass("Enter your Sarvam API key (hidden): ").strip()
    if not server.KEY: raise SystemExit("No key entered. No requests sent.")
    print("Testing chat with a fictional policy...")
    with TestClient(server.app,headers={"X-BimaVani":"1"}) as client:
        def post(path, **params):
            r=client.post("/api/"+path,**params)
            if r.status_code!=200: raise SystemExit(str(r.json().get("detail","Check the API configuration.")))
            return r
        doc=post("upload",files={"file":("test.txt",b"Example only. The waiting period for a fictional benefit is 47 days.")}).json()
        result=post("chat",json={"question":"How many days is the waiting period for the fictional benefit?",
                                  "documents":[doc["id"]]}).json()
        if result["local"] or "47" not in result["answer"] or not result["sources"]:
            raise SystemExit("The model did not return a supported answer. Review the key and model configuration.")
        print("Grounded chat passed. Testing speech synthesis...")
        wav=post("speak",json={"language":"en-IN","text":"What is a waiting period?"}).content
        print("Synthesis passed. Testing speech recognition...")
        text=post("transcribe",files={"file":("test.wav",wav,"audio/wav")},data={"lang":"en-IN"}).json()["text"]
        print("Speech recognition returned:",text)
        print("All three endpoints responded. Check the transcript against 'What is a waiting period?'.")

if __name__=="__main__": check()
