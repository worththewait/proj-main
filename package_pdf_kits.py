import csv
import shutil
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from pypdf import PdfReader

BASE = Path("docs/知识库初始化_PDF")
STAGE = BASE / "_stage"
if STAGE.exists():
    shutil.rmtree(STAGE)

CAT_ASCII = {"行业": ("Industry", "行业知识库"), "企业": ("Enterprise", "企业知识库"), "部门": ("Department", "部门知识库"), "个人": ("Personal", "个人知识库")}
LIB_ASCII = {
    "船舶行业研究库": "industry-research",
    "船舶技术与标准库": "industry-standards",
    "综合院研究成果库": "institute-research",
    "综合院制度与能力库": "institute-management",
    "经济研究与市场分析库": "economics-market",
    "规划政策与智库成果库": "economics-policy",
    "船舶工业数据资源库": "digital-data",
    "数智化项目与产品库": "digital-projects",
    "船舶标准规范库": "standards",
    "标准编制与研究库": "standards-research",
    "专利检索与分析库": "ip-patents",
    "知识产权管理与成果库": "ip-management",
    "我的研究资料库": "personal-research",
    "我的写作素材库": "personal-writing",
}
SLUG = {
    "Review of Maritime Transport 2024": "review-of-maritime-transport-2024",
    "Review of Maritime Transport 2024 中文概览": "review-of-maritime-transport-2024-cn-overview",
    "《国内航行海船建造规范》2025": "ccs-domestic-sea-going-construction-rules-2025",
    "SOLAS 1974 国际会议文件": "imo-solas-1974-conference-document",
    "中船集团控股上市公司2024年度集体业绩说明会": "cssc-listed-companies-2024-results-briefing",
    "中国船舶集团官网": "cssc-group-about",
    "中央企业合规管理办法": "sasac-central-enterprise-compliance-measures",
    "“十四五”智能制造发展规划": "china-14th-five-year-intelligent-manufacturing-plan",
    "关于加快内河船舶绿色智能发展的实施意见": "hebei-inland-ship-green-intelligent-implementation",
    "中华人民共和国数据安全法": "china-data-security-law",
    "中华人民共和国标准化法": "china-standardization-law",
    "《专利导航指南》系列国家标准解读": "cnipa-patent-navigation-guide-interpretation",
    "WIPO 专利分析": "wipo-patent-analytics",
    "中华人民共和国专利法（2020年修正）": "china-patent-law-2020",
    "知识产权强国建设纲要（2021—2035年）": "china-ip-powerhouse-outline-2021-2035",
    "国家科技报告服务系统": "nstrs-home",
    "GB/T 9704-2012 党政机关公文格式（题录页）": "gb-t-9704-2012-official-document-format",
}
README = """知识库初始化 PDF 文档包
=========================

本包内所有文档文件均为 PDF，不含 HTML、DOC 或 DOCX。
文件名使用英文短名，中文标题与来源见同目录的 manifest.csv。
下载/生成日期：2026-11-24。

类型说明：
- original_pdf：从官方站点直接下载的 PDF 原件。
- webpage_print_pdf：官方站点没有提供原始 PDF，由官方公开网页正文打印生成；已保留原文链接，排版可能与原网页不同。
- standard_metadata_pdf：标准题录/说明页打印 PDF，不是标准全文。

使用边界：
- 公开可访问不等于可以复制、上传或对外传播，请遵守原网站使用条款。
- 标准全文、IMO/CCS 规范等可能有版权或付费限制；内部初始化之外不得擅自再分发。
- 网页打印 PDF 只用于内部资料索引和初始化，不作为正式出版物。
- 个人库只放公开模板/题录，不放个人真实资料。
- 正式上线前请法务/保密部门确认。
"""

rows = []
with (BASE / "下载总清单.csv").open(encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        rows.append(row)
assert len(rows) == 28, len(rows)

# clean old zips
for scope, (folder_ascii, zip_cn) in CAT_ASCII.items():
    (BASE / f"{zip_cn}.zip").unlink(missing_ok=True)
    (STAGE / folder_ascii).mkdir(parents=True, exist_ok=True)

manifest_by_scope = {k: [] for k in CAT_ASCII}
for row in rows:
    scope = row["scope"]
    org = row["org"]
    lib = row["library"]
    title = row["title"]
    kind_cn = row["source_type"]
    kind = "original_pdf" if kind_cn == "原始PDF" else ("webpage_print_pdf" if "网页" in kind_cn else "standard_metadata_pdf")
    lib_ascii = LIB_ASCII[lib]
    slug = SLUG.get(title)
    if not slug:
        raise KeyError(f"Missing slug for {title}")
    src = BASE / row["file"]
    if not src.exists():
        raise FileNotFoundError(src)
    pages = len(PdfReader(str(src)).pages)
    folder = STAGE / CAT_ASCII[scope][0] / lib_ascii
    folder.mkdir(parents=True, exist_ok=True)
    dest_name = f"{len(list(folder.glob('*.pdf'))) + 1:02d}-{slug}.pdf"
    dest = folder / dest_name
    shutil.copy2(src, dest)
    manifest_by_scope[scope].append({
        "scope": scope, "org": org, "library": lib,
        "file": f"{CAT_ASCII[scope][0]}/{lib_ascii}/{dest_name}",
        "title": title, "source_type": kind, "url": row["url"], "pages": pages, "note": row["note"],
    })

for scope, (folder_ascii, zip_cn) in CAT_ASCII.items():
    folder = STAGE / folder_ascii
    (folder / "README.txt").write_text(README, encoding="utf-8")
    with (folder / "manifest.csv").open("w", newline="", encoding="utf-8-sig") as f:
        fields = ["scope", "org", "library", "file", "title", "source_type", "url", "pages", "note"]
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(manifest_by_scope[scope])
    zpath = BASE / f"{zip_cn}.zip"
    with ZipFile(zpath, "w", compression=ZIP_DEFLATED, compresslevel=6) as z:
        for p in sorted(folder.rglob("*")):
            if p.is_file() and not p.name.startswith("._"):
                z.write(p, p.relative_to(STAGE).as_posix())
    print(zip_cn, zpath.stat().st_size, len(manifest_by_scope[scope]))

# validate zips
for scope, (folder_ascii, zip_cn) in CAT_ASCII.items():
    zpath = BASE / f"{zip_cn}.zip"
    with ZipFile(zpath) as z:
        bad = z.testzip()
        names = z.namelist()
        pdfs = [n for n in names if n.lower().endswith(".pdf")]
        non_pdf = [n for n in names if not n.lower().endswith(".pdf")]
        assert not bad, (zpath, bad)
        assert len(pdfs) == len(manifest_by_scope[scope]), (zpath, len(pdfs))
        assert not [n for n in names if n.startswith("._") or "/._" in n]
        print("VALID", zip_cn, "pdf", len(pdfs), "nonpdf", non_pdf)
