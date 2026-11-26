from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
from openpyxl.utils import get_column_letter

OUT = "docs/知识库初始化库结构与文档清单.xlsx"

libraries = [
    # scope, org, name, id, positioning, visibility, owner, docs
    ("行业", "船舶行业", "船舶行业研究库", "ind-research", "行业运行、市场、战略研究", "平台已开通知识库的用户", "平台知识库管理员", [
        ("《中国船舶工业年鉴（2025）》", "PDF", "行业年鉴", "公开可获取（可能收费/需购买）", "中国船舶工业行业协会/年鉴编辑部", "采购或授权后入库；仅做索引时可保留题录"),
        ("《中国船舶工业发展报告（2025）》", "PDF", "行业报告", "公开可获取（可能收费/需授权）", "行业协会/行业研究机构", "确认版权和版本后入库"),
        ("《全球造船市场年度分析（2025）》", "PDF", "市场报告", "公开可获取（第三方付费）", "Clarksons/行业研究机构", "取得授权后入库，禁止直接外传"),
        ("《船舶工业经济运行月报（2025）》", "PDF", "行业月报", "公开可获取（可能订阅）", "行业协会/研究机构", "按订阅权限入库并标注来源"),
    ]),
    ("行业", "船舶行业", "船舶技术与标准库", "ind-standard", "船舶技术规范、国际公约、船级社规范", "平台已开通知识库的用户", "平台标准管理员", [
        ("CCS《钢质海船入级规范（2025）》", "PDF", "船级社规范", "公开（CCS官网可获取，需核对版本）", "中国船级社 CCS", "保留官网来源和版本号后入库"),
        ("IMO《SOLAS/MARPOL/COLREG 公约汇编》", "PDF", "国际公约", "公开可获取（IMO版权，部分收费）", "国际海事组织 IMO", "使用官方版本；不擅自复制受限全文"),
        ("《DNV/ABS/LR 船级社规范目录》", "PDF", "规范目录", "公开（官网可获取）", "DNV / ABS / LR", "目录可入库，全文按各船级社许可"),
        ("《船舶设计建造标准清单（GB/T、CB/T）》", "XLSX", "标准清单", "公开可获取（标准全文通常付费）", "国家标准/行业标准出版机构", "清单可入库；标准全文采购后关联"),
    ]),
    ("企业", "中船综合院", "综合院研究成果库", "ent-research", "院级研究成果、行业报告、智库产品", "中船综合院成员", "院知识库管理员", [
        ("《中船综合院科研成果年报》", "PDF", "院内研究", "内部（需授权/脱敏）", "中船综合院", "按院内公开范围审批后入库"),
        ("《船舶工业高质量发展研究报告》", "PDF", "院内研究", "内部（需授权/脱敏）", "中船综合院", "确认可公开范围，去除客户与项目敏感信息"),
        ("《海洋工程装备产业研究报告》", "PDF", "院内研究", "内部（需授权/脱敏）", "中船综合院", "按报告密级设置访问范围"),
        ("《船舶工业经济运行分析（院内版）》", "DOCX", "院内研究", "内部（需授权/脱敏）", "中船综合院", "版本、作者和引用范围需登记"),
    ]),
    ("企业", "中船综合院", "综合院制度与能力库", "ent-management", "院组织、制度、资质、服务能力", "中船综合院成员", "院综合管理部门", [
        ("《中船综合院组织架构与部门职责》", "PDF", "院内制度", "内部（需授权）", "中船综合院", "确认最新版本后入库"),
        ("《科研项目管理办法》", "DOCX", "院内制度", "内部（需授权）", "中船综合院", "仅院内制度公开范围可见"),
        ("《科技成果与专家管理办法》", "DOCX", "院内制度", "内部（需授权）", "中船综合院", "专家个人信息需脱敏"),
        ("《资质证书与服务能力手册》", "PDF", "院内制度", "内部（需授权）", "中船综合院", "证书扫描件和有效期需核对"),
    ]),
    ("部门", "经济研究中心", "经济研究与市场分析库", "dept-econ-market", "船舶经济、市场、价格、需求预测", "经济研究中心成员；跨中心需授权", "经济研究中心负责人", [
        ("《船舶工业经济运行分析报告》", "PDF", "部门研究", "内部（需授权/脱敏）", "经济研究中心", "按报告密级入库"),
        ("《全球造船市场月度监测》", "PDF", "部门研究", "内部（含第三方数据，需授权）", "经济研究中心", "第三方数据需确认订阅许可"),
        ("《船舶价格指数与成本分析》", "XLSX", "部门数据", "内部（需授权）", "经济研究中心", "数据口径、时间范围和来源必须标注"),
        ("《航运市场与新船需求预测》", "PDF", "部门研究", "内部（需授权/脱敏）", "经济研究中心", "预测模型和假设可单独归档"),
    ]),
    ("部门", "经济研究中心", "规划政策与智库成果库", "dept-econ-policy", "规划、政策、产业链、智库专报", "经济研究中心成员；跨中心需授权", "经济研究中心负责人", [
        ("《船舶工业“十五五”发展规划研究》", "PDF", "部门研究", "内部（需授权/脱敏）", "经济研究中心", "未发布版本按内部资料管理"),
        ("《船舶工业产业链图谱》", "PDF", "部门研究", "内部（需授权）", "经济研究中心", "图谱底稿和引用数据一并归档"),
        ("《海洋工程装备政策文件汇编》", "PDF", "公开政策汇编", "公开政策文本（内部整理，需核对原文）", "国家部委/地方政府公开文件", "保留原文链接和发布日期，避免只存二手汇编"),
        ("《智库专报与决策咨询报告选编》", "PDF", "部门研究", "内部（需授权/脱敏）", "经济研究中心", "按专报密级和报送范围授权"),
    ]),
    ("部门", "数智中心", "船舶工业数据资源库", "dept-digital-data", "指标口径、行业数据、主数据、数据治理", "数智中心成员；跨中心需授权", "数智中心负责人", [
        ("《船舶工业统计指标口径手册》", "PDF", "部门数据", "内部（需授权）", "数智中心", "口径变更需版本化"),
        ("《造船完工量、新接订单、手持订单数据表》", "XLSX", "部门数据", "内部（需授权）", "数智中心", "按数据权限开放，禁止外传原始表"),
        ("《船舶企业主数据目录》", "XLSX", "部门数据", "内部（需授权）", "数智中心", "企业名称、统一社会信用代码需校验"),
        ("《数据治理与安全分级规范》", "DOCX", "院内制度", "内部（需授权）", "数智中心", "与院保密制度对齐后发布"),
    ]),
    ("部门", "数智中心", "数智化项目与产品库", "dept-digital-project", "大模型、知识库、数据中台、转型案例", "数智中心成员；跨中心需授权", "数智中心负责人", [
        ("《船舶行业大模型应用方案》", "PDF", "部门研究", "内部（需授权/脱敏）", "数智中心", "去除供应商报价和未公开参数"),
        ("《知识库与智能问答建设方案》", "DOCX", "部门研究", "内部（需授权）", "数智中心", "与当前平台架构映射后再入库"),
        ("《数据中台需求规格说明书》", "DOCX", "部门研究", "内部（需授权）", "数智中心", "需求版本和验收标准需保留"),
        ("《数字化转型案例集》", "PDF", "部门研究", "内部（需授权/脱敏）", "数智中心", "客户名称、项目数据脱敏"),
    ]),
    ("部门", "标准中心", "船舶标准规范库", "dept-standard-reg", "标准体系、船级社规范、国际标准", "标准中心成员；跨中心需授权", "标准中心负责人", [
        ("《船舶标准体系表》", "XLSX", "标准清单", "内部整理（标准题录公开，全文需采购）", "标准中心", "题录可内部检索，全文按标准版权管理"),
        ("CCS《钢质海船入级规范》", "PDF", "船级社规范", "公开（官网可获取，需核对版本）", "中国船级社 CCS", "保留版本和生效日期"),
        ("《IMO/ISO 船舶标准目录》", "XLSX", "标准清单", "公开题录（部分全文收费）", "IMO / ISO", "只存题录时标注官方链接"),
        ("《船舶标准更新月报》", "PDF", "部门研究", "内部（需授权）", "标准中心", "月报引用标准时保留版本"),
    ]),
    ("部门", "标准中心", "标准编制与研究库", "dept-standard-research", "标准制修订、草案、解读、对标", "标准中心成员；跨中心需授权", "标准中心负责人", [
        ("《标准制修订项目清单》", "XLSX", "部门数据", "内部（需授权）", "标准中心", "项目状态、起草单位和节点需维护"),
        ("《标准草案与征求意见稿汇编》", "DOCX", "部门研究", "内部（需授权/脱敏）", "标准中心", "未发布草案按内部资料管理"),
        ("《重点标准解读材料》", "PDF", "部门研究", "内部（需授权）", "标准中心", "引用标准原文并注明条款"),
        ("《国际标准对标研究报告》", "PDF", "部门研究", "内部（需授权/脱敏）", "标准中心", "对标版本和日期需登记"),
    ]),
    ("部门", "知识产权中心", "专利检索与分析库", "dept-ip-patent", "专利导航、专利地图、预警", "知识产权中心成员；跨中心需授权", "知识产权中心负责人", [
        ("《绿色船舶专利导航报告》", "PDF", "专利分析", "内部（分析报告需授权；专利文献公开）", "知识产权中心", "报告内部使用，专利题录可关联公开专利库"),
        ("《智能船舶专利地图》", "PDF", "专利分析", "内部（需授权）", "知识产权中心", "标注检索式、数据源和检索日"),
        ("《主要船企专利布局分析》", "PDF", "专利分析", "内部（需授权/脱敏）", "知识产权中心", "企业竞争分析限制在授权范围"),
        ("《船舶行业专利预警简报》", "PDF", "专利分析", "内部（需授权）", "知识产权中心", "预警结论需复核后发布"),
    ]),
    ("部门", "知识产权中心", "知识产权管理与成果库", "dept-ip-management", "制度、专利软著、成果转化", "知识产权中心成员；跨中心需授权", "知识产权中心负责人", [
        ("《知识产权管理制度汇编》", "PDF", "院内制度", "内部（需授权）", "知识产权中心", "制度版本和生效日期必须完整"),
        ("《专利与软件著作权清单》", "XLSX", "部门数据", "内部（需授权；著录项目公开）", "知识产权中心", "权利状态、申请人和法律状态需更新"),
        ("《科技成果转化案例集》", "PDF", "部门研究", "内部（需授权/脱敏）", "知识产权中心", "合同金额和合作方信息脱敏"),
        ("《技术秘密与合同模板》", "DOCX", "院内制度", "内部（需授权）", "知识产权中心", "仅授权人员可下载，模板版本受控"),
    ]),
    ("个人", "当前用户", "我的研究资料库", "personal-research-{userId}", "个人研究笔记、调研、文献摘录", "仅本人", "当前用户", [
        ("《个人研究笔记》", "DOCX", "个人资料", "私有（仅本人）", "本人创建", "默认仅本人可见；如需共享单独授权"),
        ("《项目调研记录》", "DOCX", "个人资料", "私有（仅本人）", "本人创建", "项目敏感信息按院保密要求处理"),
        ("《文献摘录与批注》", "PDF/DOCX", "个人资料", "私有（仅本人；原文版权另计）", "本人整理", "仅存摘录时注明出处，不整篇传播"),
        ("《报告草稿与版本》", "DOCX", "个人资料", "私有（仅本人）", "本人创建", "版本历史保留，发布前走审核"),
    ]),
    ("个人", "当前用户", "我的写作素材库", "personal-writing-{userId}", "模板、数据图表、已核查素材、成果归档", "仅本人", "当前用户", [
        ("《常用报告模板》", "DOCX", "个人资料", "私有（仅本人）", "本人创建/院内公开模板", "使用院内模板时确认模板公开范围"),
        ("《个人数据图表》", "XLSX/PNG", "个人资料", "私有（仅本人）", "本人整理", "图表源数据和口径一并保存"),
        ("《已核查写作素材》", "PDF/DOCX", "个人资料", "私有（仅本人；核查状态为准）", "本人上传", "只有核查通过状态可用于写作引用"),
        ("《个人成果归档》", "PDF/DOCX", "个人资料", "私有（仅本人）", "本人创建", "可按项目、年度建立子目录"),
    ]),
]

wb = Workbook()
ws = wb.active
ws.title = "库结构"

header_fill = PatternFill("solid", fgColor="245BFF")
header_font = Font(name="Microsoft YaHei", size=11, bold=True, color="FFFFFF")
body_font = Font(name="Microsoft YaHei", size=10, color="1D2433")
small_font = Font(name="Microsoft YaHei", size=9, color="626D82")
line = Side(style="thin", color="DCE4F0")
thin = Border(left=line, right=line, top=line, bottom=line)
center = Alignment(horizontal="center", vertical="center", wrap_text=True)
left = Alignment(horizontal="left", vertical="top", wrap_text=True)

headings = ["序号", "范围", "归属", "库名称", "建议 ID", "定位", "默认可见范围", "库负责人", "首批文档数", "初始化状态"]
ws.append(headings)
for c in range(1, len(headings) + 1):
    cell = ws.cell(1, c)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = center
    cell.border = thin
ws.row_dimensions[1].height = 28

scope_fill = {
    "行业": PatternFill("solid", fgColor="EAF2FF"),
    "企业": PatternFill("solid", fgColor="F0EDFF"),
    "部门": PatternFill("solid", fgColor="E8F6F5"),
    "个人": PatternFill("solid", fgColor="F3F5F9"),
}
for i, lib in enumerate(libraries, 1):
    scope, org, name, kid, positioning, visibility, owner, docs = lib
    ws.append([i, scope, org, name, kid, positioning, visibility, owner, len(docs), "待初始化"])
    for c in range(1, len(headings) + 1):
        cell = ws.cell(ws.max_row, c)
        cell.font = body_font
        cell.border = thin
        cell.alignment = center if c in (1, 2, 9, 10) else left
    ws.cell(ws.max_row, 2).fill = scope_fill[scope]
    ws.row_dimensions[ws.max_row].height = 38

widths = [6, 9, 18, 24, 22, 34, 28, 18, 11, 12]
for i, width in enumerate(widths, 1):
    ws.column_dimensions[get_column_letter(i)].width = width
ws.freeze_panes = "A2"
ws.auto_filter.ref = f"A1:J{ws.max_row}"
ws.sheet_view.showGridLines = False
ws.page_setup.orientation = "landscape"
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 0

# 文档清单
ws2 = wb.create_sheet("首批文档清单")
doc_head = ["序号", "范围", "归属", "库名称", "库 ID", "文档名称", "文档类型", "材料性质", "公开属性", "建议来源", "入库/版权处理", "备注"]
ws2.append(doc_head)
for c in range(1, len(doc_head) + 1):
    cell = ws2.cell(1, c)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = center
    cell.border = thin
ws2.row_dimensions[1].height = 30

public_fill = {
    "公开": PatternFill("solid", fgColor="E9F5ED"),
    "付费": PatternFill("solid", fgColor="FFF4DC"),
    "内部": PatternFill("solid", fgColor="FFF1F2"),
    "私有": PatternFill("solid", fgColor="F1F4F8"),
}
row_no = 0
for scope, org, name, kid, positioning, visibility, owner, docs in libraries:
    for doc in docs:
        row_no += 1
        title, ftype, nature, public, source, handling = doc
        note = "题录/版本需核实"
        if "个人" in scope:
            note = "仅本人可见"
        elif "公开" in public:
            note = "核对版本与官网来源"
        elif "内部" in public:
            note = "确认密级并脱敏后入库"
        ws2.append([row_no, scope, org, name, kid, title, ftype, nature, public, source, handling, note])
        r = ws2.max_row
        for c in range(1, len(doc_head) + 1):
            cell = ws2.cell(r, c)
            cell.font = body_font
            cell.border = thin
            cell.alignment = center if c in (1, 2, 7, 8, 9, 12) else left
        ws2.cell(r, 2).fill = scope_fill[scope]
        if public.startswith("公开（") or public.startswith("公开政策"):
            fill = public_fill["公开"]
        elif public.startswith("公开可获取"):
            fill = public_fill["付费"]
        elif public.startswith("内部"):
            fill = public_fill["内部"]
        else:
            fill = public_fill["私有"]
        ws2.cell(r, 9).fill = fill
        ws2.row_dimensions[r].height = 44

doc_widths = [6, 9, 16, 22, 20, 34, 11, 15, 27, 30, 32, 25]
for i, width in enumerate(doc_widths, 1):
    ws2.column_dimensions[get_column_letter(i)].width = width
ws2.freeze_panes = "A2"
ws2.auto_filter.ref = f"A1:L{ws2.max_row}"
ws2.sheet_view.showGridLines = False
ws2.page_setup.orientation = "landscape"
ws2.page_setup.fitToWidth = 1
ws2.page_setup.fitToHeight = 0

# 说明
ws3 = wb.create_sheet("初始化说明")
ws3.sheet_view.showGridLines = False
ws3.column_dimensions["A"].width = 24
ws3.column_dimensions["B"].width = 56
ws3.column_dimensions["C"].width = 42

def section_title(row, text):
    cell = ws3.cell(row, 1, text)
    cell.font = Font(name="Microsoft YaHei", size=13, bold=True, color="1D2433")
    cell.fill = PatternFill("solid", fgColor="EDF2FB")
    ws3.merge_cells(start_row=row, start_column=1, end_row=row, end_column=3)
    cell.alignment = Alignment(vertical="center")
    ws3.row_dimensions[row].height = 26
    return row + 1

def table_header(row, values):
    for i, value in enumerate(values, 1):
        cell = ws3.cell(row, i, value)
        cell.fill = PatternFill("solid", fgColor="245BFF")
        cell.font = header_font
        cell.alignment = center
        cell.border = thin
    return row + 1

r = 1
ws3.merge_cells("A1:C1")
ws3["A1"] = "知识库初始化：库结构与首批文档说明"
ws3["A1"].font = Font(name="Microsoft YaHei", size=16, bold=True, color="1D2433")
ws3["A1"].alignment = Alignment(vertical="center")
ws3.row_dimensions[1].height = 32
r = 3
ws3.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
ws3.cell(r, 1, "说明：下表中的文档名称是首批初始化的建议样例，不代表已经取得全文或确认真实版本。公开属性需要按实际文件、版本和授权再次核实；内部材料需先完成脱敏、密级确认和授权。")
ws3.cell(r, 1).font = Font(name="Microsoft YaHei", size=10, color="8C5B08")
ws3.cell(r, 1).fill = PatternFill("solid", fgColor="FFF4DC")
ws3.cell(r, 1).alignment = left
ws3.row_dimensions[r].height = 52
r += 2

r = section_title(r, "公开属性")
r = table_header(r, ["属性", "含义", "入库建议"])
public_rows = [
    ("公开", "IMO/CCS/船级社规范、政府公开政策、专利文献等，可在官网获取或公开检索", "保留官方来源、版本和发布日期；全文复制仍需核对版权/许可"),
    ("公开可获取（可能收费/需授权）", "年鉴、行业报告、标准全文、市场报告等，公开销售或需订阅", "采购/授权后入库；无授权时仅保留题录和链接"),
    ("内部", "中船综合院、部门研究报告、制度、数据、专利分析等", "完成密级确认和脱敏，按部门/角色授权"),
    ("私有", "个人研究笔记、写作素材、成果归档", "仅本人可见，不进入公共检索"),
    ("待核实", "标题、版本、发布机构或公开范围尚未确认", "核实后再入库，不直接作为正式资料"),
]
for item in public_rows:
    for i, value in enumerate(item, 1):
        cell = ws3.cell(r, i, value)
        cell.font = body_font
        cell.border = thin
        cell.alignment = left
    ws3.row_dimensions[r].height = 42
    r += 1
r += 1

r = section_title(r, "库字段结构")
r = table_header(r, ["字段", "说明", "示例"])
for item in [
    ("id", "库唯一 ID，建议按范围加前缀", "ind-research / dept-econ-market"),
    ("scope", "范围枚举", "industry / enterprise / department / personal"),
    ("orgId / orgName", "所属组织或中心", "cimtec / 经济研究中心"),
    ("ownerId", "库负责人", "用户 ID 或管理员账号"),
    ("visibility / acl", "默认可见范围和授权对象", "organization / department / private"),
    ("description / tags", "库定位和检索标签", "船舶市场；标准规范"),
    ("status / docCount / createdAt", "状态、文档数和创建时间", "active / 待初始化"),
]:
    for i, value in enumerate(item, 1):
        cell = ws3.cell(r, i, value)
        cell.font = body_font
        cell.border = thin
        cell.alignment = left
    r += 1
r += 1

r = section_title(r, "文档字段结构")
r = table_header(r, ["字段", "说明", "示例"])
for item in [
    ("docId / kbId", "文档唯一 ID 和所属库", "doc-001 / ind-research"),
    ("title / fileType / version", "标题、格式和版本", "船舶工业年鉴 / PDF / 2025"),
    ("source / securityLevel", "来源和密级", "CCS / 公开；院内报告 / 内部"),
    ("secretStatus / parseStatus", "涉密审查和解析状态", "已通过 / 已解析"),
    ("uploadedBy / createdAt", "上传人和入库时间", "admin / 2026-11-24"),
]:
    for i, value in enumerate(item, 1):
        cell = ws3.cell(r, i, value)
        cell.font = body_font
        cell.border = thin
        cell.alignment = left
    r += 1
r += 1

r = section_title(r, "初始化顺序")
steps = [
    "1. 建组织树：中船综合院 → 经济研究中心、数智中心、标准中心、知识产权中心。",
    "2. 先建 2 个行业库、2 个企业库、8 个部门库；部门库按四个中心各 2 个。",
    "3. 每个库设置负责人、默认可见范围和授权对象。",
    "4. 每个库先导入 4 份首批文档，统一登记来源、版本、密级，并走涉密检测/解析。",
    "5. 为当前用户及其他账号各建 2 个个人库。",
    "6. 验证数量：行业 2、企业 2、部门 8、个人每个账号 2；只有已通过涉密检测的文档可检索/引用。",
]
for step in steps:
    ws3.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    cell = ws3.cell(r, 1, step)
    cell.font = body_font
    cell.alignment = Alignment(vertical="center", wrap_text=True)
    cell.fill = PatternFill("solid", fgColor="FBFCFE")
    cell.border = thin
    ws3.row_dimensions[r].height = 28
    r += 1

wb.save(OUT)
print(OUT)
print("libraries", len(libraries), "docs", row_no)
