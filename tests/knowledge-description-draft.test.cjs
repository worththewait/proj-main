const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load() {
  const file = path.join(__dirname, '..', 'src', 'knowledge-description-draft.js');
  const window = {};
  const limitFile = path.join(__dirname, '..', 'src', 'knowledge-description-limit.js');
  vm.runInNewContext(fs.readFileSync(limitFile, 'utf8'), { window });
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window });
  return window.BaigeKnowledgeDescriptionDraft;
}

test('没有已有描述时依据名称与部门生成非空建议，重试产生稳定的不同表达', () => {
  const api = load();
  assert.equal(typeof api?.generate, 'function');
  const input = { name: '船舶经济研究知识库', desc: '', dept: '经济研究中心' };
  const first = api.generate(input);
  const retry = api.generate(input, 1);
  assert.match(first, /船舶经济研究/);
  assert.match(first, /经济研究中心/);
  assert.notEqual(first, retry);
  assert.equal(first, api.generate(input, 0));
  assert.equal(retry, api.generate(input, 1));
  assert.ok(first.length <= 1000 && retry.length <= 1000);
  assert.doesNotMatch(first + retry, /已收录|文档数量|已接入|数据来源/);
});

test('已有描述的具体领域内容被保留，不凭空扩写事实', () => {
  const api = load();
  const desc = '造船市场、船价指数与航运周期研究，支撑经济性论证。';
  const input = { name: '船舶经济研究知识库', desc, dept: '经济研究中心' };
  for (const attempt of [0, 1, 2]) {
    const output = api.generate(input, attempt);
    assert.ok(output.includes(desc));
    assert.ok(output.length <= 1000);
    assert.doesNotMatch(output, /已收录|已接入|数据来源/);
  }
  assert.notEqual(api.generate(input, 0), api.generate(input, 1));
});

test('长输入、空白和代理对字符均按表单的 1000 UTF-16 单元约束', () => {
  const api = load();
  const full = '航运'.repeat(500);
  assert.equal(api.generate({ name: '船海', desc: full }), full);
  const original = '造船市场与绿色船舶技术。'.repeat(30);
  const input = { name: '船海', desc: original };
  assert.ok(original.length > 200 && original.length < 1000);
  assert.ok(api.generate(input).includes(original));
  assert.equal(input.desc, original);
  const truncated = api.generate({ name: '船海', desc: '航'.repeat(999) + '😀' });
  assert.equal(truncated.length, 999);
  assert.doesNotMatch(truncated, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u);
  const long = api.generate({ name: '船舶'.repeat(100), desc: '', dept: '😀'.repeat(100) }, 1);
  assert.ok(long.trim());
  assert.ok(long.length <= 1000);
  assert.doesNotMatch(long, /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u);
  assert.ok(api.generate({ name: '  ', desc: '  ', dept: '' }).trim());
});

test('根据仅重复名称的描述生成可读建议，采纳后再次生成不会叠加用途句', () => {
  const api = load();
  const name = '船舶经济研究知识库';
  assert.match(api.generate({ name, desc: name }), /以船舶经济研究为主题/);
  const initial = '造船市场、船价指数与航运周期研究。';
  const approved = api.generate({ name, desc: initial });
  assert.equal(api.generate({ name, desc: approved }, 1), api.generate({ name, desc: initial }, 1));
});
