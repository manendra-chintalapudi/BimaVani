"""Local policy extraction and search. No network or persistence of private files."""
from collections import Counter
from io import BytesIO
from pathlib import Path
from threading import Lock
import gzip, hashlib, json, math, re, shutil, subprocess, sys, zipfile
import pypdfium2 as pdfium
from docx import Document

CATALOG = Path(__file__).parent / "data" / "catalog.json.gz"
pdf_lock = Lock()  # PDFium is not thread safe.
LIMIT = 25 * 1024**2

def pdf_pages(raw, ocr=False):
    if b"%PDF-" not in raw[:1024]:
        raise ValueError("This does not appear to be a PDF.")
    pages, skipped = [], []
    with pdf_lock, pdfium.PdfDocument(raw) as pdf:
        if len(pdf) > 400:
            raise ValueError("Split this PDF into files of up to 400 pages.")
        scans = 0
        for i in range(len(pdf)):
            page = pdf[i]
            textpage = page.get_textpage()
            text = textpage.get_text_bounded().strip()
            textpage.close()
            if len(text) < 30 and ocr and shutil.which("tesseract") and scans < 10:
                scans += 1
                image = page.render(scale=min(2, 2300 / max(page.get_size()))).to_pil()
                buffer = BytesIO()
                image.save(buffer, format="PNG")
                try:
                    result = subprocess.run(["tesseract","stdin","stdout","-l","eng"],
                        input=buffer.getvalue(), capture_output=True, timeout=15)
                    text = result.stdout.decode(errors="replace").strip() or text
                except subprocess.TimeoutExpired:
                    pass
            page.close()
            if len(text) < 30:
                skipped.append(i + 1)
            pages.append(text)
    return pages, skipped

def extract(name, raw):
    if not raw or len(raw) > LIMIT:
        raise ValueError("Select a non-empty file up to 25 MB.")
    ext = Path(name).suffix.lower()
    skipped = []
    if ext == ".pdf":
        pages, skipped = pdf_pages(raw, True)
    elif ext == ".txt":
        text = raw.decode("utf-8-sig")
        if "\x00" in text:
            raise ValueError("Save the file as UTF-8 text.")
        pages = [text]
    elif ext == ".docx":
        with zipfile.ZipFile(BytesIO(raw)) as archive:
            if "word/document.xml" not in archive.namelist() or sum(f.file_size for f in archive.infolist()) > 40*1024**2:
                raise ValueError("This Word document is invalid or too large when expanded.")
        doc = Document(BytesIO(raw))
        pages = ["\n".join([p.text for p in doc.paragraphs] + [
            " | ".join(cell.text for cell in row.cells) for table in doc.tables for row in table.rows])]
    elif ext == ".doc":
        if not raw.startswith(bytes.fromhex("d0cf11e0a1b11ae1")) or not shutil.which("antiword"):
            raise ValueError("Save this legacy .doc as .docx or PDF, or install Antiword.")
        pages = [subprocess.run(["antiword","-"],input=raw,capture_output=True,timeout=12,check=True).stdout.decode(errors="replace")]
    else:
        raise ValueError("Choose a PDF, DOCX, DOC or TXT file.")
    if not any(p.strip() for p in pages) or (ext == ".pdf" and len(skipped) == len(pages) and not any(len(p)>5 for p in pages)):
        raise ValueError("No readable text. Export a searchable PDF, or install Tesseract for scans.")
    if sum(map(len,pages)) > 2_000_000:
        raise ValueError("This file contains too much text. Split it into smaller parts.")
    return {"name":name,"pages":pages,"skipped":skipped}

def index(folder):
    manifest = json.loads((folder / "document_manifest.json").read_text(encoding="utf8"))
    docs = {}
    for item in manifest["documents"]:
        path = (folder / item["relative_path"]).resolve()
        if not path.is_relative_to(folder.resolve()):
            raise ValueError("Invalid manifest path")
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != item["sha256"]:
            raise ValueError(f"Check the original file for {path.name}")
        pages, skipped = pdf_pages(data)
        assert len(pages) == item["pages"] and any(pages), path.name
        docs[item["sha256"][:16]] = dict(name=path.name,pages=pages,url=item["source_url"],
            skipped=skipped,insurer=item["insurer"],kind=item["document_type"])
    CATALOG.parent.mkdir(exist_ok=True)
    with gzip.open(CATALOG, "wt", encoding="utf8") as output:
        json.dump(docs, output, ensure_ascii=False)
    print(len(docs), "documents,", sum(len(d["pages"]) for d in docs.values()), "pages verified")

STOP = set("a an the is my this that policy policies cover covered coverage of for in and or if are can me how what which does do with these it about much i you please tell explain compare plan plans".split())
def tokens(text):
    return [w.rstrip("s") if len(w)>4 else w for w in re.findall(r"[^\W_]+",text.lower()) if w not in STOP]

def search(doc, query, limit):
    terms = set(tokens(query))
    if not terms or re.search(r"\b(summari[sz]e|compare|overview|summary)\b",query,re.I):
        terms.update("benefit waiting period exclusion limit hospitalization deductible hospitalisation".split())
    chunks, counts = [], Counter()
    for number, page in enumerate(doc["pages"],1):
        page = re.sub(r"\s+", " ", page).strip()
        for start in range(0,len(page),1250):
            part = page[start:start+1500]
            words = Counter(tokens(part))
            counts.update(words.keys())
            chunks.append((number,part,words))
            if start+1500 >= len(page): break
    def score(row):
        words = row[2]
        return sum(math.log(1+(len(chunks)+1)/(counts[t]+1)) * (1+math.log(words[t]))
                   for t in terms if words[t])
    ranked = sorted(chunks,key=score,reverse=True)
    return [dict(name=doc["name"], page=n if doc["name"].lower().endswith(".pdf") else None,
                 text=part, url=doc.get("url")) for n,part,words in ranked[:limit] if score((n,part,words))>0]

if __name__ == "__main__":
    index(Path(sys.argv[1]))
