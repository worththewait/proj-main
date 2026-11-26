from openpyxl import load_workbook
from openpyxl.styles import Font, PatternFill, Border, Side, Alignment
from openpyxl.utils import get_column_letter

PATH = "docs/知识库初始化库结构与文档清单.xlsx"
wb = load_workbook(PATH)
ws = wb["首批文档清单"]

# Rename the old mixed column to clarify it is a business/source judgment.
ws["I1"] = "资料属性（业务）"
ws["M1"] = "互联网公开性（需核实）"
ws["N1"] = "是否可直接上传全文"
ws["O1"] = "建议动作"

header_fill = PatternFill("solid", fgColor="245BFF")
header_font = Font(name="Microsoft YaHei", size=11, bold=True, color="FFFFFF")
body_font = Font(name="Microsoft YaHei", size=10, color="1D2433")
line = Side(style="thin", color="DCE4F0")
thin = Border(left=line, right=line, top=line, bottom=line)
left = Alignment(horizontal="left", vertical="top", wrap_text=True)
center = Alignment(horizontal="center", vertical="center", wrap_text=True)

for c in (13, 14, 15):
    cell = ws.cell(1, c)
    cell.fill = header_fill
    cell.font = header_font
    cell.alignment = center
    cell.border = thin

def internet_status(value):
    if value.startswith("私有"):
        return "非公开（仅本人）"
    if value.startswith("内部整理"):
        return "题录公开，全文付费/需采购"
    if value.startswith("内部"):
        return "非互联网公开（内部授权）"
    if value.startswith("公开题录"):
        return "题录公开，全文付费/需授权"
    if value.startswith("公开政策文本"):
        return "公开可访问（需核对原文）"
    if value.startswith("公开可获取"):
        return "可能付费/需授权，不能直接转载"
    if value.startswith("公开（"):
        return "官方站点可访问（需核对使用条款）"
    return "未核实"

def can_upload(value):
    if value.startswith("私有") or value.startswith("内部"):
        return "否，先审批/脱敏"
    if value.startswith("公开可获取"):
        return "否，先采购/取得授权"
    if value.startswith("公开题录") or value.startswith("内部整理"):
        return "否，仅可存题录/链接"
    if value.startswith("公开政策文本"):
        return "可以，保留原文来源"
    if value.startswith("公开（"):
        return "谨慎，仅题录/链接；全文按许可"
    return "未核实，暂不入库"

def action(value):
    if value.startswith("私有"):
        return "仅本人可见；不进入公共检索"
    if value.startswith("内部"):
        return "密级确认、脱敏、授权后再入库"
    if value.startswith("公开题录") or value.startswith("内部整理"):
        return "只登记题录和官方链接，全文另行采购"
    if value.startswith("公开可获取"):
        return "先采购/授权；无授权时只保留题录"
    if value.startswith("公开政策文本"):
        return "保留发布机关、文号和原文链接后入库"
    if value.startswith("公开（"):
        return "保留官网来源/版本；不默认复制、转载全文"
    return "核实来源和许可后再决定"

fill_map = {
    "公开可访问": PatternFill("solid", fgColor="E9F5ED"),
    "官方站点可访问": PatternFill("solid", fgColor="E9F5ED"),
    "公开政策": PatternFill("solid", fgColor="E9F5ED"),
    "可能付费": PatternFill("solid", fgColor="FFF4DC"),
    "题录公开": PatternFill("solid", fgColor="FFF4DC"),
    "非互联网公开": PatternFill("solid", fgColor="FFF1F2"),
    "非公开": PatternFill("solid", fgColor="F1F4F8"),
    "未核实": PatternFill("solid", fgColor="F3F5F9"),
}

for r in range(2, ws.max_row + 1):
    public = ws.cell(r, 9).value or ""
    ws.cell(r, 13, internet_status(public))
    ws.cell(r, 14, can_upload(public))
    ws.cell(r, 15, action(public))
    for c in (13, 14, 15):
        cell = ws.cell(r, c)
        cell.font = body_font
        cell.border = thin
        cell.alignment = left
    status = ws.cell(r, 13).value
    for key, fill in fill_map.items():
        if status.startswith(key):
            ws.cell(r, 13).fill = fill
            break

ws.column_dimensions["I"].width = 26
ws.column_dimensions["J"].width = 30
ws.column_dimensions["K"].width = 32
ws.column_dimensions["L"].width = 24
ws.column_dimensions["M"].width = 31
ws.column_dimensions["N"].width = 26
ws.column_dimensions["O"].width = 34
ws.auto_filter.ref = f"A1:O{ws.max_row}"

# Legal/authorization sheet
if "公开性与法律责任" in wb.sheetnames:
    del wb["公开性与法律责任"]
legal = wb.create_sheet("公开性与法律责任")
legal.sheet_view.showGridLines = False
legal.column_dimensions["A"].width = 26
legal.column_dimensions["B"].width = 52
legal.column_dimensions["C"].width = 42

def section(row, text):
    cell = legal.cell(row, 1, text)
    cell.font = Font(name="Microsoft YaHei", size=13, bold=True, color="1D2433")
    cell.fill = PatternFill("solid", fgColor="EDF2FB")
    legal.merge_cells(start_row=row, start_column=1, end_row=row, end_column=3)
    legal.row_dimensions[row].height = 26
    return row + 1

def head(row, vals):
    for i, v in enumerate(vals, 1):
        c = legal.cell(row, i, v)
        c.fill = header_fill
        c.font = header_font
        c.alignment = center
        c.border = thin
    return row + 1

r = 1
legal.merge_cells("A1:C1")
legal["A1"] = "知识库初始化：互联网公开性与法律责任说明"
legal["A1"].font = Font(name="Microsoft YaHei", size=16, bold=True, color="1D2433")
legal["A1"].alignment = Alignment(vertical="center")
legal.row_dimensions[1].height = 32
r = 3
legal.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
legal.cell(r, 1, "核心结论：能通过互联网访问，不等于可以复制、上传、入库或对外传播。初始化前应逐份核实公开性、版权/许可、密级和授权范围；本表不能替代法务或保密部门意见。")
legal.cell(r, 1).font = Font(name="Microsoft YaHei", size=10, bold=True, color="8C5B08")
legal.cell(r, 1).fill = PatternFill("solid", fgColor="FFF4DC")
legal.cell(r, 1).alignment = left
legal.row_dimensions[r].height = 54
r += 2

r = section(r, "先区分三个层级")
r = head(r, ["判断层级", "含义", "风险"])
for item in [
    ("1. 互联网可访问", "官网、公开数据库或公开页面上能看到题录或全文", "公开可见不等于允许复制、批量下载或转载"),
    ("2. 可合法复制/入库", "版权、许可、订阅合同或权利人授权允许存入系统", "付费报告、标准全文、年鉴、市场报告通常需要采购/授权"),
    ("3. 可对外传播", "允许向其他部门、单位或公众提供访问或下载", "内部资料、客户数据、未公开项目材料通常禁止对外"),
]:
    for i, v in enumerate(item, 1):
        c = legal.cell(r, i, v)
        c.font = body_font
        c.border = thin
        c.alignment = left
    legal.row_dimensions[r].height = 44
    r += 1
r += 1

r = section(r, "按资料类型判断")
r = head(r, ["资料类型", "公开性/授权判断", "初始化建议"])
for item in [
    ("法律法规、政府政策", "通常公开，保留发布机关、文号和原文链接", "可入库；核对原文与发布日期"),
    ("国家标准/行业标准题录", "题录公开；标准全文通常受版权保护、需购买", "只存题录和标准号；全文采购后关联"),
    ("CCS/IMO/船级社规范", "官网可能提供下载，但使用条款可能限制转载", "优先存官网链接/题录；全文按具体许可处理"),
    ("年鉴、行业报告、市场报告", "多数为付费出版物或订阅报告", "未采购/未授权时不得上传全文"),
    ("院内研究报告、制度、部门数据", "非互联网公开，属于内部资料", "密级确认、脱敏、授权后入库"),
    ("专利文献", "专利公开文本可检索；分析报告可能另有版权", "专利题录可关联公开库；分析报告按内部资料"),
    ("个人笔记、写作素材", "非公开个人资料", "仅本人可见，不进入公共检索"),
]:
    for i, v in enumerate(item, 1):
        c = legal.cell(r, i, v)
        c.font = body_font
        c.border = thin
        c.alignment = left
    legal.row_dimensions[r].height = 42
    r += 1
r += 1

r = section(r, "初始化安全做法")
for text in [
    "1. 先建库和字段，不急于导入全文；每个库先放 2—4 条题录或自编脱敏样例。",
    "2. 对外部资料记录来源、作者/机构、版本、发布日期、原文链接和许可状态。",
    "3. 仅对政府公开政策、自编材料、已取得书面授权/采购的资料上传全文。",
    "4. 标准全文、年鉴、行业报告、市场报告在未取得授权前，只保留题录和链接。",
    "5. 院内、部门和个人资料先做密级、个人信息、客户信息脱敏，再按权限入库。",
    "6. 不抓取需要登录、付费墙或明确禁止批量下载的网站；不把百度文库、道客巴巴等转载件当公开原文。",
    "7. 正式初始化前请法务/保密部门确认；本表是风险分类建议，不是法律意见。",
]:
    legal.merge_cells(start_row=r, start_column=1, end_row=r, end_column=3)
    c = legal.cell(r, 1, text)
    c.font = body_font
    c.alignment = left
    c.border = thin
    c.fill = PatternFill("solid", fgColor="FBFCFE")
    legal.row_dimensions[r].height = 30
    r += 1

# Place legal sheet after docs and before existing explanation sheet.
order = ["库结构", "首批文档清单", "公开性与法律责任", "初始化说明"]
wb._sheets = [wb[name] for name in order if name in wb.sheetnames]
wb.save(PATH)
print("updated", PATH)
