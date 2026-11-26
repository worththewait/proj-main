from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
from openpyxl.utils import get_column_letter

OUT = "docs/知识库初始化_互联网公开文档清单.xlsx"

# scope, org, library, id, positioning, visibility, docs
libs = [
    ("行业", "船舶行业", "船舶行业研究库", "ind-research", "行业运行、市场、战略研究", "平台已开通知识库的用户", [
        ("Review of Maritime Transport 2024", "PDF", "联合国贸发会议 UNCTAD", "https://unctad.org/system/files/official-document/rmt2024_en.pdf", "官方公开报告", "仅链接/题录；全文按 UNCTAD 条款", "可保存链接和题录", "不批量转载；保留来源"),
        ("Review of Maritime Transport 2024（中文概览）", "PDF", "联合国贸发会议 UNCTAD", "https://unctad.org/system/files/official-document/rmt2024overview_ch.pdf", "官方公开报告", "仅链接/题录；全文按 UNCTAD 条款", "可保存链接和题录", "中文概览，非全文翻译"),
        ("The Role of Shipbuilding in Maritime Decarbonisation", "HTML", "经济合作与发展组织 OECD", "https://www.oecd.org/en/publications/the-role-of-shipbuilding-in-maritime-decarbonisation_0c8362c0-en.html", "官方公开报告", "仅链接/题录；全文按 OECD 条款", "可保存链接和题录", "造船与航运脱碳研究"),
    ]),
    ("行业", "船舶行业", "船舶技术与标准库", "ind-standard", "船舶技术规范、国际公约、船级社规范", "平台已开通知识库的用户", [
        ("《钢质海船入级规范》2024", "PDF", "中国船级社 CCS", "https://www.ccs.org.cn/ccswz/articleDetail?id=202406120326276668&columnId=201900002000000011", "官方公开规范", "仅链接/题录；全文按 CCS 使用条款", "可保存官网链接和题录", "官网注明转载需注明来源"),
        ("List of IMO Conventions", "HTML", "国际海事组织 IMO", "https://www.imo.org/en/About/Conventions/Pages/ListOfConventions.aspx", "官方公开网页", "仅链接/题录；公约文本按 IMO 版权条款", "可保存链接和题录", "含 SOLAS、MARPOL、COLREG 等入口"),
        ("DNV Rules and Standards", "HTML", "挪威船级社 DNV", "https://www.dnv.com/rules-standards/", "官方公开网页", "仅链接/题录；全文按 DNV 条款", "可保存链接和题录", "船级社规范入口"),
    ]),
    ("企业", "中船综合院", "综合院研究成果库", "ent-research", "院级公开成果、集团公开信息、行业研究", "中船综合院成员", [
        ("中船集团控股上市公司2024年度集体业绩说明会", "HTML", "中国船舶集团 CSSC", "http://www.cssc.net.cn/n5/n18/c31886/content.html", "官方公开网页", "仅链接/题录", "可保存链接和题录", "集团公开新闻，不是院内报告"),
        ("创新图强推进中船集团高质量发展", "HTML", "国家发展改革委 NDRC", "https://www.ndrc.gov.cn/xwdt/ztzl/NEW_srxxgcjjpjjsx/jjsxyjqk/qzkzk2025/202508/XJPJJSXLLHSJ/202601/t20260109_1403151_ext.html", "官方公开网页", "仅链接/题录", "可保存链接和题录", "公开文章，可用于集团情况参考"),
        ("The Role of Shipbuilding in Maritime Decarbonisation", "HTML", "OECD", "https://www.oecd.org/en/publications/the-role-of-shipbuilding-in-maritime-decarbonisation_0c8362c0-en.html", "官方公开报告", "仅链接/题录", "可保存链接和题录", "行业背景参考"),
    ]),
    ("企业", "中船综合院", "综合院制度与能力库", "ent-management", "公开合规制度、集团公开信息", "中船综合院成员", [
        ("中央企业合规管理办法", "HTML", "国务院国资委 SASAC", "http://wap.sasac.gov.cn/n2588035/c26018430/content.html", "官方公开政策", "可保存全文/链接", "可保存全文并注明来源", "适用于中央企业合规管理"),
        ("中国船舶集团官网", "HTML", "中国船舶集团 CSSC", "http://www.cssc.net.cn/", "官方公开网页", "仅链接/题录", "可保存链接和题录", "集团公开信息入口"),
    ]),
    ("部门", "经济研究中心", "经济研究与市场分析库", "dept-econ-market", "公开市场、航运、造船研究", "经济研究中心成员；跨中心需授权", [
        ("Review of Maritime Transport 2024", "PDF", "UNCTAD", "https://unctad.org/system/files/official-document/rmt2024_en.pdf", "官方公开报告", "仅链接/题录", "可保存链接和题录", "全球航运市场年度报告"),
        ("The Role of Shipbuilding in Maritime Decarbonisation", "HTML", "OECD", "https://www.oecd.org/en/publications/the-role-of-shipbuilding-in-maritime-decarbonisation_0c8362c0-en.html", "官方公开报告", "仅链接/题录", "可保存链接和题录", "造船业与航运脱碳"),
        ("中船集团控股上市公司2024年度集体业绩说明会", "HTML", "中国船舶集团 CSSC", "http://www.cssc.net.cn/n5/n18/c31886/content.html", "官方公开网页", "仅链接/题录", "可保存链接和题录", "集团公开经营信息"),
    ]),
    ("部门", "经济研究中心", "规划政策与智库成果库", "dept-econ-policy", "公开产业政策、规划、绿色船舶", "经济研究中心成员；跨中心需授权", [
        ("关于加快内河船舶绿色智能发展的实施意见", "HTML", "工业和信息化部等五部委（河北省工信厅转载）", "https://gxt.hebei.gov.cn/main/policy/zxzcdetail?id=a4d3c276-502d-4621-96d7-b9df3d791ff2", "官方公开政策", "可保存全文/链接", "可保存全文并注明来源", "公开政策转载页"),
        ("“十四五”智能制造发展规划", "PDF", "工业和信息化部等八部门", "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm", "官方公开政策", "可保存全文/链接", "可保存全文并注明来源", "政策原文页含PDF附件"),
    ]),
    ("部门", "数智中心", "船舶工业数据资源库", "dept-digital-data", "公开数据法规、智能制造政策", "数智中心成员；跨中心需授权", [
        ("中华人民共和国数据安全法", "HTML", "全国人大常委会（地方政府网站转载）", "https://www.xjpcsc.gov.cn/article/00d23fea89a54c2087832a9ee0405d8e", "官方公开法律", "可保存全文/链接", "可保存全文并注明来源", "建议另核对全国人大官方版本"),
        ("“十四五”智能制造发展规划", "PDF", "工业和信息化部等八部门", "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm", "官方公开政策", "可保存全文/链接", "可保存全文并注明来源", "政策原文页含PDF附件"),
    ]),
    ("部门", "数智中心", "数智化项目与产品库", "dept-digital-project", "公开数字化政策、合规要求", "数智中心成员；跨中心需授权", [
        ("“十四五”智能制造发展规划", "PDF", "工业和信息化部等八部门", "https://www.gov.cn/zhengce/zhengceku/2021-12/28/content_5664996.htm", "官方公开政策", "可保存全文/链接", "可保存全文并注明来源", "项目政策依据"),
        ("中华人民共和国数据安全法", "HTML", "全国人大常委会（地方政府网站转载）", "https://www.xjpcsc.gov.cn/article/00d23fea89a54c2087832a9ee0405d8e", "官方公开法律", "可保存全文/链接", "可保存全文并注明来源", "数据项目合规依据"),
    ]),
    ("部门", "标准中心", "船舶标准规范库", "dept-standard-reg", "公开标准题录、船级社规范、IMO", "标准中心成员；跨中心需授权", [
        ("《钢质海船入级规范》2024", "PDF", "中国船级社 CCS", "https://www.ccs.org.cn/ccswz/articleDetail?id=202406120326276668&columnId=201900002000000011", "官方公开规范", "仅链接/题录", "可保存链接和题录", "官网PDF入口"),
        ("List of IMO Conventions", "HTML", "国际海事组织 IMO", "https://www.imo.org/en/About/Conventions/Pages/ListOfConventions.aspx", "官方公开网页", "仅链接/题录", "可保存链接和题录", "国际公约入口"),
        ("国家标准全文公开系统", "HTML", "国家市场监督管理总局/国家标准委", "https://openstd.samr.gov.cn/bzgk/std/index", "官方公开标准平台", "仅标准题录/链接；全文以平台为准", "可保存标准题录和链接", "不批量下载标准全文"),
    ]),
    ("部门", "标准中心", "标准编制与研究库", "dept-standard-research", "公开标准化法律、标准题录", "标准中心成员；跨中心需授权", [
        ("中华人民共和国标准化法", "HTML", "全国人大常委会（国家标准委转载）", "https://www.sac.gov.cn/xw/bzhyw/art/2017/art_c8c43f36717b4b62b60817fb30b8dad3.html", "官方公开法律", "可保存全文/链接", "可保存全文并注明来源", "标准化工作法律依据"),
        ("GB/T 12926—2025 船舶工艺术语 船舶建造质量检验", "标准题录", "国家标准全文公开系统", "https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=C93AEB575ABC1944E66BC6915721AF16", "官方公开标准题录", "仅题录+链接；全文以下载页为准", "可保存题录和链接", "标准全文状态以平台为准"),
        ("GB/T 7727—2025 船舶通用术语", "标准题录", "国家标准全文公开系统", "https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=24B249D74BF65438ACA527FC857D5477", "官方公开标准题录", "仅题录+链接；全文以下载页为准", "可保存题录和链接", "标准全文状态以平台为准"),
    ]),
    ("部门", "知识产权中心", "专利检索与分析库", "dept-ip-patent", "公开专利法、专利导航、WIPO分析", "知识产权中心成员；跨中心需授权", [
        ("《专利导航指南》系列国家标准（GB/T 39551-2020）解读", "HTML", "国家知识产权局 CNIPA", "https://www.cnipa.gov.cn/art/2020/11/24/art_66_155207.html", "官方公开网页", "仅链接/题录", "可保存链接和题录", "专利导航方法说明"),
        ("WIPO Patent Analytics / 专利分析", "HTML", "世界知识产权组织 WIPO", "https://www.wipo.int/zh/web/patent-analytics", "官方公开网页", "仅链接/题录", "可保存链接和题录", "公开专利分析报告入口"),
        ("中华人民共和国专利法（2020年修正）", "HTML", "全国人大常委会（国家知识产权局转载）", "https://www.cnipa.gov.cn/art/2020/11/23/art_97_155167.html", "官方公开法律", "可保存全文/链接", "可保存全文并注明来源", "专利法律依据"),
    ]),
    ("部门", "知识产权中心", "知识产权管理与成果库", "dept-ip-management", "公开知识产权战略、法律", "知识产权中心成员；跨中心需授权", [
        ("知识产权强国建设纲要（2021—2035年）", "HTML", "中共中央、国务院（国家知识产权局发布）", "https://www.cnipa.gov.cn/art/2021/9/22/art_53_170293.html", "官方公开政策", "可保存全文/链接", "可保存全文并注明来源", "知识产权战略文件"),
        ("中华人民共和国专利法（2020年修正）", "HTML", "全国人大常委会（国家知识产权局转载）", "https://www.cnipa.gov.cn/art/2020/11/23/art_97_155167.html", "官方公开法律", "可保存全文/链接", "可保存全文并注明来源", "专利法律依据"),
    ]),
    ("个人", "当前用户", "我的研究资料库", "personal-research-{userId}", "个人研究模板、公开科技报告格式", "仅本人", [
        ("国家科技报告服务系统", "HTML", "中国科学技术信息研究所", "https://www.nstrs.cn/", "官方公开平台", "仅链接/题录；全文按平台规则", "可保存链接和题录", "社会公众可浏览摘要"),
        ("科技报告格式模板", "DOC", "国家科技报告服务系统", "https://www.nstrs.cn/UserDir/Documents/科技报告格式模板.doc", "官方公开模板", "可下载模板，保留来源", "可保存模板文件并注明来源", "用于个人报告结构参考"),
    ]),
    ("个人", "当前用户", "我的写作素材库", "personal-writing-{userId}", "个人写作模板、公文格式规范", "仅本人", [
        ("GB/T 9704—2012 党政机关公文格式", "标准题录", "国家标准全文公开系统", "https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=F3CC9BEF482524C895FDA7A08BB4A70E", "官方公开标准题录", "仅题录+链接；全文以平台为准", "可保存题录和链接", "公文写作格式参考"),
        ("科技报告格式模板", "DOC", "国家科技报告服务系统", "https://www.nstrs.cn/UserDir/Documents/科技报告格式模板.doc", "官方公开模板", "可下载模板，保留来源", "可保存模板文件并注明来源", "个人写作结构参考"),
    ]),
]

wb = Workbook()
ws = wb.active
ws.title = "库结构"
header_fill = PatternFill("solid", fgColor="245BFF")
header_font = Font(name="Microsoft YaHei", size=11, bold=True, color="FFFFFF")
body_font = Font(name="Microsoft YaHei", size=10, color="1D2433")
link_font = Font(name="Microsoft YaHei", size=9, color="245BFF", underline="single")
line = Side(style="thin", color="DCE4F0")
thin = Border(left=line, right=line, top=line, bottom=line)
center = Alignment(horizontal="center", vertical="center", wrap_text=True)
left = Alignment(horizontal="left", vertical="top", wrap_text=True)
scope_fill = {
    "行业": PatternFill("solid", fgColor="EAF2FF"),
    "企业": PatternFill("solid", fgColor="F0EDFF"),
    "部门": PatternFill("solid", fgColor="E8F6F5"),
    "个人": PatternFill("solid", fgColor="F3F5F9"),
}

headers = ["序号", "范围", "归属", "库名称", "建议 ID", "定位", "默认可见范围", "公开文档数", "初始化状态"]
ws.append(headers)
for c in range(1, len(headers) + 1):
    cell = ws.cell(1, c)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = center
    cell.border = thin
ws.row_dimensions[1].height = 28
for i, (scope, org, name, kid, positioning, visibility, docs) in enumerate(libs, 1):
    ws.append([i, scope, org, name, kid, positioning, visibility, len(docs), "待初始化"])
    r = ws.max_row
    for c in range(1, len(headers) + 1):
        cell = ws.cell(r, c)
        cell.font = body_font
        cell.border = thin
        cell.alignment = center if c in (1, 2, 8, 9) else left
    ws.cell(r, 2).fill = scope_fill[scope]
    ws.row_dimensions[r].height = 38
for i, width in enumerate([6, 9, 18, 24, 24, 34, 28, 12, 12], 1):
    ws.column_dimensions[get_column_letter(i)].width = width
ws.freeze_panes = "A2"
ws.auto_filter.ref = f"A1:I{ws.max_row}"
ws.sheet_view.showGridLines = False
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1

# docs sheet
ws2 = wb.create_sheet("互联网公开文档")
doc_headers = ["序号", "范围", "归属", "库名称", "库 ID", "文档名称", "类型", "来源机构", "官方链接", "公开类型", "入库方式", "是否可直接上传全文", "使用边界"]
ws2.append(doc_headers)
for c in range(1, len(doc_headers) + 1):
    cell = ws2.cell(1, c)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = center
    cell.border = thin
ws2.row_dimensions[1].height = 32
row = 0
for scope, org, name, kid, positioning, visibility, docs in libs:
    for doc in docs:
        row += 1
        title, ftype, source, url, public_type, mode, upload, boundary = doc
        ws2.append([row, scope, org, name, kid, title, ftype, source, url, public_type, mode, upload, boundary])
        r = ws2.max_row
        for c in range(1, len(doc_headers) + 1):
            cell = ws2.cell(r, c)
            cell.font = body_font
            cell.border = thin
            cell.alignment = center if c in (1, 2, 7, 10, 12) else left
        ws2.cell(r, 2).fill = scope_fill[scope]
        link = ws2.cell(r, 9)
        link.hyperlink = url
        link.font = link_font
        ws2.row_dimensions[r].height = 42
for i, width in enumerate([6, 9, 16, 22, 21, 38, 10, 28, 50, 18, 30, 24, 28], 1):
    ws2.column_dimensions[get_column_letter(i)].width = width
ws2.freeze_panes = "A2"
ws2.auto_filter.ref = f"A1:M{ws2.max_row}"
ws2.sheet_view.showGridLines = False
ws2.page_setup.orientation = "landscape"
ws2.page_setup.fitToWidth = 1

# notes sheet
ws3 = wb.create_sheet("使用说明")
ws3.sheet_view.showGridLines = False
ws3.column_dimensions["A"].width = 24
ws3.column_dimensions["B"].width = 92
ws3.merge_cells("A1:B1")
ws3["A1"] = "知识库初始化：互联网公开文档使用说明"
ws3["A1"].font = Font(name="Microsoft YaHei", size=16, bold=True, color="1D2433")
ws3["A1"].alignment = Alignment(vertical="center")
ws3.row_dimensions[1].height = 32
notes = [
    ("清单口径", "本表只收官方公开网页、官方公开PDF、公开标准题录和公开模板，不含院内报告、付费报告、数据库下载件或编造文档。"),
    ("核心提醒", "互联网可访问不等于可以复制、上传或对外传播。初始化建议只保存“题录 + 官方链接”，全文按各来源的使用条款另行确认。"),
    ("标准类", "国家标准全文公开系统对部分标准提供在线阅读/下载，部分只提供题录；请以具体标准页面的状态为准，不批量抓取。"),
    ("IMO / CCS / DNV", "官网可访问的规范、公约和规则有各自版权/使用条款；建议只存题录和链接，不默认转载全文。"),
    ("报告类", "UNCTAD、OECD、CSSC 等官方公开报告可用于内部参考，但要保留来源、版本和发布日期，不对外再分发。"),
    ("个人库", "个人库不应放入公共文档；这里只列公开的写作/科技报告格式模板，作为个人研究和写作的结构参考。"),
    ("初始化建议", "先建空库，每库放 2—3 条公开题录和链接；确认需要全文且许可明确的，再逐份入库。正式使用前请法务/保密部门确认。"),
    ("核实日期", "2026-11-24。链接和页面内容可能更新，入库前请重新核对。"),
]
r = 3
for label, text in notes:
    a = ws3.cell(r, 1, label)
    b = ws3.cell(r, 2, text)
    a.font = Font(name="Microsoft YaHei", size=10, bold=True, color="1D2433")
    b.font = Font(name="Microsoft YaHei", size=10, color="1D2433")
    a.alignment = left
    b.alignment = left
    a.fill = PatternFill("solid", fgColor="EDF2FB")
    a.border = thin
    b.border = thin
    ws3.row_dimensions[r].height = 48
    r += 1

wb.save(OUT)
print(OUT)
print("libraries", len(libs), "docs", row)
