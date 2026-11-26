import csv
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlparse

from openpyxl import load_workbook

ROOT = Path("docs/知识库公开文档_下载")
CACHE = Path(tempfile.mkdtemp(prefix="kb-public-cache-"))
MANIFEST = ROOT / "下载清单.csv"
CATEGORIES = ["行业", "企业", "部门", "个人"]
CATEGORY_DIR = {"行业": "行业知识库", "企业": "企业知识库", "部门": "部门知识库", "个人": "个人知识库"}

# 官网页面中可直接取得原始 PDF 的特例
DIRECT = {
    "https://www.ccs.org.cn/ccswz/articleDetail?id=202406120326276668&columnId=201900002000000011": "https://www.ccs.org.cn/ccswz/file/download?fileid=202407030558527576",
}

# 需要从落地页中抓取附件 PDF 的页面
ATTACHMENT_PAGES = {
    "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm",
}

def run(cmd, timeout=90):
    return subprocess.run(cmd, capture_output=True, timeout=timeout)

def safe_name(name, max_len=110):
    name = re.sub(r'[\\/:*?"<>|\r\n\t]+', " ", name)
    name = re.sub(r"\s+", " ", name).strip().strip(".")
    return name[:max_len] or "document"

def fetch(url, dest_stem):
    """Download one URL. Returns (path, status, content_type, final_url)."""
    with tempfile.NamedTemporaryFile(delete=False) as tmp:
        temp = Path(tmp.name)
    headers = temp.with_suffix(".headers")
    cmd = [
        "curl", "-L", "--fail", "--max-time", "90", "--retry", "2",
        "-A", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36",
        "-D", str(headers), "-o", str(temp), url,
    ]
    try:
        proc = run(cmd)
        header_text = headers.read_text("utf-8", "ignore") if headers.exists() else ""
        content_type = ""
        for line in header_text.splitlines():
            if line.lower().startswith("content-type:"):
                content_type = line.split(":", 1)[1].strip().lower()
        final_url = url
        for line in header_text.splitlines():
            if line.lower().startswith("location:"):
                final_url = line.split(":", 1)[1].strip()
        if proc.returncode != 0:
            temp.unlink(missing_ok=True)
            headers.unlink(missing_ok=True)
            return None, f"HTTP/下载失败({proc.returncode})", content_type, final_url
        head = temp.read_bytes()[:8]
    except Exception as exc:
        temp.unlink(missing_ok=True)
        headers.unlink(missing_ok=True)
        return None, f"下载异常: {exc.__class__.__name__}", "", url
    finally:
        headers.unlink(missing_ok=True)

    ext = ""
    if head.startswith(b"%PDF"):
        ext = ".pdf"
    elif "pdf" in content_type:
        ext = ".pdf"
    elif "msword" in content_type:
        ext = ".doc"
    elif "officedocument.wordprocessingml" in content_type:
        ext = ".docx"
    elif "text/html" in content_type or "application/xhtml" in content_type:
        ext = ".html"
    else:
        suffix = Path(urlparse(url).path).suffix.lower()
        ext = suffix if suffix in (".pdf", ".doc", ".docx", ".html", ".htm") else ".bin"
    dest = dest_stem.parent / (dest_stem.name + ext)
    shutil.move(str(temp), dest)
    status = "已保存网页" if ext == ".html" else "已下载文件"
    return dest, status, content_type, final_url

def find_pdf(page_url):
    """Fetch a page and return first PDF attachment URL, without saving the page."""
    with tempfile.NamedTemporaryFile(delete=False) as tmp:
        t = Path(tmp.name)
    try:
        proc = run(["curl", "-L", "--fail", "--max-time", "60", "-A", "Mozilla/5.0", "-o", str(t), page_url])
        if proc.returncode != 0:
            return None
        html = t.read_text("utf-8", "ignore")
        matches = re.findall(r'href=["\']([^"\']+\.pdf(?:\?[^"\']*)?)["\']', html, re.I)
        if not matches:
            return None
        href = matches[0]
        if href.startswith("http"):
            return href
        from urllib.parse import urljoin
        return urljoin(page_url, href)
    finally:
        t.unlink(missing_ok=True)

wb = load_workbook("docs/知识库初始化_互联网公开文档清单.xlsx", data_only=True)
ws = wb["互联网公开文档"]
rows = []
for r in range(2, ws.max_row + 1):
    rows.append({
        "scope": ws.cell(r, 2).value,
        "org": ws.cell(r, 3).value,
        "library": ws.cell(r, 4).value,
        "title": ws.cell(r, 6).value,
        "type": ws.cell(r, 7).value,
        "source": ws.cell(r, 8).value,
        "url": ws.cell(r, 9).value,
        "public_type": ws.cell(r, 10).value,
    })

ROOT.mkdir(parents=True, exist_ok=True)
cached = {}
results = []

for index, item in enumerate(rows, 1):
    scope = item["scope"]
    category = CATEGORY_DIR[scope]
    lib_dir = ROOT / category / safe_name(item["library"])
    lib_dir.mkdir(parents=True, exist_ok=True)
    url = item["url"]
    stem = f"{index:02d} {safe_name(item['title'])}"
    base = lib_dir / stem

    if url in cached:
        src, status, ctype, final_url = cached[url]
        if src and Path(src).exists():
            dest = base.with_suffix(Path(src).suffix)
            shutil.copy2(src, dest)
            results.append({**item, "local_file": str(dest.relative_to(ROOT)), "status": status, "content_type": ctype, "final_url": final_url})
        else:
            results.append({**item, "local_file": "", "status": status, "content_type": ctype, "final_url": final_url})
        continue

    actual_url = DIRECT.get(url, url)
    # For attachment pages, try to obtain the original PDF first.
    if url in ATTACHMENT_PAGES:
        pdf = find_pdf(url)
        if pdf:
            actual_url = pdf

    dest, status, ctype, final_url = fetch(actual_url, base)
    cached[url] = (str(dest) if dest else None, status, ctype, final_url)
    results.append({**item, "local_file": str(dest.relative_to(ROOT)) if dest else "", "status": status, "content_type": ctype, "final_url": final_url})

# Manifest
with MANIFEST.open("w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=["scope", "org", "library", "title", "type", "source", "url", "local_file", "status", "content_type", "final_url"])
    writer.writeheader()
    for item in results:
        writer.writerow({k: item.get(k, "") for k in writer.fieldnames})

# Category readmes and zips
readme = """知识库初始化公开文档包
=========================

本包仅收录官方公开网页、官方公开 PDF、公开标准题录或公开模板，用于知识库初始化。
下载日期：2026-11-24

说明：
1. 互联网可访问不等于可以复制、上传或对外传播。建议只保留题录和官方链接。
2. HTML 文件是原站公开网页的本地快照；标准题录页不等于标准全文。
3. 遇到 403/登录/付费墙的页面没有绕过，已在下载清单中标注。
4. 公开报告和规范的版权归原机构所有，请按各网站使用条款使用。
5. 个人库只放公开写作/科技报告格式模板，不放个人资料。
"""

for scope in CATEGORIES:
    cat = CATEGORY_DIR[scope]
    folder = ROOT / cat
    folder.mkdir(exist_ok=True)
    (folder / "下载说明.txt").write_text(readme, encoding="utf-8")
    # copy manifest for this category
    with (folder / "下载清单.csv").open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=["scope", "org", "library", "title", "type", "source", "url", "local_file", "status", "content_type", "final_url"])
        writer.writeheader()
        for item in results:
            if item["scope"] == scope:
                writer.writerow({k: item.get(k, "") for k in writer.fieldnames})
    zip_path = ROOT / f"{cat}.zip"
    if zip_path.exists():
        zip_path.unlink()
    proc = run(["zip", "-r", "-q", str(zip_path), cat], timeout=120)
    print("zip", zip_path, "rc", proc.returncode)

# Master zip with all categories and manifest
master = ROOT / "知识库初始化_公开文档_总包.zip"
if master.exists():
    master.unlink()
run(["zip", "-r", "-q", str(master), "行业知识库", "企业知识库", "部门知识库", "个人知识库", "下载清单.csv"], timeout=120)
print("master", master)
print("docs", len(results), "downloaded", sum(1 for x in results if x["local_file"]))
print("failures")
for x in results:
    if not x["local_file"]:
        print(" -", x["scope"], x["title"], x["status"], x["url"])
