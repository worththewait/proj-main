import csv
import shutil
import subprocess
from pathlib import Path
from pypdf import PdfReader

BASE = Path("docs/知识库初始化_PDF")
BASE.mkdir(parents=True, exist_ok=True)
SRC = Path("/tmp/pdfcheck")
PAGES = Path("/tmp/pdfpages")

# (scope, org, library, [(title, source_file, source_type, source_url, note), ...])
PLAN = [
    ("行业", "船舶行业", "船舶行业研究库", [
        ("Review of Maritime Transport 2024", SRC / "rmt.pdf", "原始PDF", "https://unctad.org/system/files/official-document/rmt2024_en.pdf", "UNCTAD 官方公开报告"),
        ("Review of Maritime Transport 2024 中文概览", SRC / "rmt_overview_ch.pdf", "原始PDF", "https://unctad.org/system/files/official-document/rmt2024overview_ch.pdf", "UNCTAD 官方中文概览"),
    ]),
    ("行业", "船舶行业", "船舶技术与标准库", [
        ("《国内航行海船建造规范》2025", SRC / "ccs2025.pdf", "原始PDF", "https://www.ccs.org.cn/ccswz/file/download?fileid=202506120425810814", "中国船级社 CCS 官方 PDF"),
        ("SOLAS 1974 国际会议文件", SRC / "solas.pdf", "原始PDF", "https://wwwcdn.imo.org/localresources/en/KnowledgeCentre/ConferencesMeetings/SOLASConferenceDocuments/SOLAS%20CONF%20D%202.pdf", "IMO 官方公开会议文件"),
    ]),
    ("企业", "中船综合院", "综合院研究成果库", [
        ("中船集团控股上市公司2024年度集体业绩说明会", PAGES / "cssc.pdf", "网页正文打印PDF", "http://www.cssc.net.cn/n5/n18/c31886/content.html", "中国船舶集团官网公开新闻"),
        ("中国船舶集团官网", PAGES / "csscabout.pdf", "网页正文打印PDF", "http://www.cssc.net.cn/n4/index.html", "中国船舶集团官网公开页面"),
    ]),
    ("企业", "中船综合院", "综合院制度与能力库", [
        ("中央企业合规管理办法", PAGES / "sasac.pdf", "网页正文打印PDF", "http://wap.sasac.gov.cn/n2588035/c26018430/content.html", "国务院国资委公开规章"),
        ("中国船舶集团官网", PAGES / "csscabout.pdf", "网页正文打印PDF", "http://www.cssc.net.cn/n4/index.html", "中国船舶集团官网公开页面"),
    ]),
    ("部门", "经济研究中心", "经济研究与市场分析库", [
        ("Review of Maritime Transport 2024", SRC / "rmt.pdf", "原始PDF", "https://unctad.org/system/files/official-document/rmt2024_en.pdf", "UNCTAD 官方公开报告"),
        ("中船集团控股上市公司2024年度集体业绩说明会", PAGES / "cssc.pdf", "网页正文打印PDF", "http://www.cssc.net.cn/n5/n18/c31886/content.html", "中国船舶集团公开经营信息"),
    ]),
    ("部门", "经济研究中心", "规划政策与智库成果库", [
        ("“十四五”智能制造发展规划", SRC / "zhizao.pdf", "原始PDF", "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm", "中国政府网公开政策 PDF 附件"),
        ("关于加快内河船舶绿色智能发展的实施意见", PAGES / "hebei.pdf", "网页正文打印PDF", "https://gxt.hebei.gov.cn/main/policy/zxzcdetail?id=a4d3c276-502d-4621-96d7-b9df3d791ff2", "河北省工信厅公开政策转载页"),
    ]),
    ("部门", "数智中心", "船舶工业数据资源库", [
        ("中华人民共和国数据安全法", PAGES / "data_law.pdf", "网页正文打印PDF", "https://www.xjpcsc.gov.cn/article/00d23fea89a54c2087832a9ee0405d8e", "公开法律全文页"),
        ("“十四五”智能制造发展规划", SRC / "zhizao.pdf", "原始PDF", "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm", "中国政府网公开政策 PDF 附件"),
    ]),
    ("部门", "数智中心", "数智化项目与产品库", [
        ("“十四五”智能制造发展规划", SRC / "zhizao.pdf", "原始PDF", "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm", "中国政府网公开政策 PDF 附件"),
        ("中华人民共和国数据安全法", PAGES / "data_law.pdf", "网页正文打印PDF", "https://www.xjpcsc.gov.cn/article/00d23fea89a54c2087832a9ee0405d8e", "公开法律全文页"),
    ]),
    ("部门", "标准中心", "船舶标准规范库", [
        ("《国内航行海船建造规范》2025", SRC / "ccs2025.pdf", "原始PDF", "https://www.ccs.org.cn/ccswz/file/download?fileid=202506120425810814", "中国船级社 CCS 官方 PDF"),
        ("SOLAS 1974 国际会议文件", SRC / "solas.pdf", "原始PDF", "https://wwwcdn.imo.org/localresources/en/KnowledgeCentre/ConferencesMeetings/SOLASConferenceDocuments/SOLAS%20CONF%20D%202.pdf", "IMO 官方公开会议文件"),
    ]),
    ("部门", "标准中心", "标准编制与研究库", [
        ("中华人民共和国标准化法", PAGES / "stdlaw.pdf", "网页正文打印PDF", "https://www.sac.gov.cn/xw/bzhyw/art/2017/art_c8c43f36717b4b62b60817fb30b8dad3.html", "国家标准委公开法律全文页"),
        ("《国内航行海船建造规范》2025", SRC / "ccs2025.pdf", "原始PDF", "https://www.ccs.org.cn/ccswz/file/download?fileid=202506120425810814", "中国船级社 CCS 官方 PDF"),
    ]),
    ("部门", "知识产权中心", "专利检索与分析库", [
        ("《专利导航指南》系列国家标准解读", PAGES / "cnipa_nav.pdf", "网页正文打印PDF", "https://www.cnipa.gov.cn/art/2020/11/24/art_66_155207.html", "国家知识产权局公开解读页"),
        ("WIPO 专利分析", PAGES / "wipo.pdf", "网页正文打印PDF", "https://www.wipo.int/zh/web/patent-analytics", "世界知识产权组织公开页面"),
    ]),
    ("部门", "知识产权中心", "知识产权管理与成果库", [
        ("中华人民共和国专利法（2020年修正）", PAGES / "patent_law.pdf", "网页正文打印PDF", "https://www.cnipa.gov.cn/art/2020/11/23/art_97_155167.html", "国家知识产权局公开法律全文页"),
        ("知识产权强国建设纲要（2021—2035年）", PAGES / "ip_outline.pdf", "网页正文打印PDF", "https://www.cnipa.gov.cn/art/2021/9/22/art_53_170293.html", "国家知识产权局公开政策全文页"),
    ]),
    ("个人", "当前用户", "我的研究资料库", [
        ("国家科技报告服务系统", PAGES / "nstrs.pdf", "网页正文打印PDF", "https://www.nstrs.cn/", "公开科技报告平台首页"),
        ("GB/T 9704-2012 党政机关公文格式（题录页）", PAGES / "gb9704.pdf", "网页正文打印PDF", "https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=F3CC9BEF482524C895FDA7A08BB4A70E", "国家标准全文公开系统题录页"),
    ]),
    ("个人", "当前用户", "我的写作素材库", [
        ("GB/T 9704-2012 党政机关公文格式（题录页）", PAGES / "gb9704.pdf", "网页正文打印PDF", "https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=F3CC9BEF482524C895FDA7A08BB4A70E", "国家标准全文公开系统题录页"),
        ("国家科技报告服务系统", PAGES / "nstrs.pdf", "网页正文打印PDF", "https://www.nstrs.cn/", "公开科技报告平台首页"),
    ]),
]

CAT = {"行业": "行业知识库", "企业": "企业知识库", "部门": "部门知识库", "个人": "个人知识库"}
ALL = []
for scope, org, lib, docs in PLAN:
    folder = BASE / CAT[scope] / lib
    folder.mkdir(parents=True, exist_ok=True)
    for i, (title, src, kind, url, note) in enumerate(docs, 1):
        if not src.exists():
            raise FileNotFoundError(f"缺少源 PDF: {src}")
        safe = "".join(ch if ch not in '\\/:*?"<>|' else " " for ch in title).strip()
        dest = folder / f"{i:02d} {safe}.pdf"
        shutil.copy2(src, dest)
        try:
            pages = len(PdfReader(str(dest)).pages)
            valid = pages > 0
        except Exception:
            pages = 0
            valid = False
        if not valid:
            raise RuntimeError(f"PDF 无效: {dest}")
        ALL.append({"scope": scope, "org": org, "library": lib, "file": str(dest.relative_to(BASE)), "title": title, "source_type": kind, "url": url, "pages": pages, "note": note})

# lists
for scope in ["行业", "企业", "部门", "个人"]:
    cat_dir = BASE / CAT[scope]
    items = [x for x in ALL if x["scope"] == scope]
    with (cat_dir / "下载清单.csv").open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=["scope", "org", "library", "file", "title", "source_type", "url", "pages", "note"])
        writer.writeheader()
        for item in items:
            writer.writerow({k: item[k] for k in writer.fieldnames})
    readme = """知识库初始化 PDF 文档包
========================

本包所有文件均为 PDF，按知识库分目录。
下载/生成日期：2026-11-24

文件类型：
- “原始PDF”：从官方站点直接下载的 PDF 原件。
- “网页正文打印PDF”：官方站点没有提供原始 PDF，由官方公开网页正文打印生成；已保留原文链接，排版可能与网页不同。

使用提醒：
1. 公开可访问不等于可以复制、上传或对外传播，请按原网站使用条款使用。
2. 标准题录页不是标准全文；需要全文时请按国家标准平台规则获取。
3. IMO、CCS 等规范有版权/使用条款，内部初始化之外不得擅自再分发。
4. 个人库只放公开模板/题录，不放个人真实资料。
5. 正式上线前请法务/保密部门确认。

每个文件来源见“下载清单.csv”的 url 列。
"""
    (cat_dir / "下载说明.txt").write_text(readme, encoding="utf-8")
    zip_name = f"{CAT[scope]}.zip"
    zip_path = BASE / zip_name
    if zip_path.exists():
        zip_path.unlink()
    subprocess.run(["zip", "-r", "-q", zip_name, CAT[scope]], cwd=BASE, check=True)
    print("ZIP", zip_path, zip_path.stat().st_size)

with (BASE / "下载总清单.csv").open("w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=["scope", "org", "library", "file", "title", "source_type", "url", "pages", "note"])
    writer.writeheader()
    for item in ALL:
        writer.writerow({k: item[k] for k in writer.fieldnames})

print("total PDFs", len(ALL))
for x in ALL:
    print(x["scope"], x["library"], x["title"], x["source_type"], x["pages"])
