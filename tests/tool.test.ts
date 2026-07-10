import { describe, expect, it } from 'vitest';
import * as addressTool from '../src/lib/core/tool';

const getParser = () => {
  expect(addressTool).toHaveProperty('parseAddressLine');
  return addressTool.parseAddressLine;
};

describe('中文地址拆分核心逻辑', () => {
  it('拆分完整省市区地址并保留详细地址', () => {
    const parseAddressLine = getParser();
    const row = parseAddressLine('广东省深圳市南山区科技园科苑路 15 号');

    expect(row.province).toBe('广东省');
    expect(row.city).toBe('深圳市');
    expect(row.district).toBe('南山区');
    expect(row.detail).toBe('科技园科苑路 15 号');
    expect(row.confidence).toBe('high');
    expect(row.postcode).toMatch(/^\d{6}$/);
  });

  it('支持省略省份的市区地址', () => {
    const parseAddressLine = getParser();
    const row = parseAddressLine('杭州市西湖区文三路90号');

    expect(row.province).toBe('浙江省');
    expect(row.city).toBe('杭州市');
    expect(row.district).toBe('西湖区');
    expect(row.detail).toBe('文三路90号');
    expect(row.confidence).toBe('medium');
  });

  it('直辖市拆分时省市字段同名', () => {
    const parseAddressLine = getParser();
    const row = parseAddressLine('北京市朝阳区建国路88号');

    expect(row.province).toBe('北京市');
    expect(row.city).toBe('北京市');
    expect(row.district).toBe('朝阳区');
    expect(row.detail).toBe('建国路88号');
    expect(row.confidence).toBe('high');
  });

  it('支持自治区和自治州地址', () => {
    const parseAddressLine = getParser();
    const row = parseAddressLine('新疆维吾尔自治区伊犁哈萨克自治州伊宁市解放路1号');

    expect(row.province).toBe('新疆维吾尔自治区');
    expect(row.city).toBe('伊犁哈萨克自治州');
    expect(row.district).toBe('伊宁市');
    expect(row.detail).toBe('解放路1号');
  });

  it('支持县级市地址', () => {
    const parseAddressLine = getParser();
    const row = parseAddressLine('江苏省苏州市昆山市前进西路1000号');

    expect(row.province).toBe('江苏省');
    expect(row.city).toBe('苏州市');
    expect(row.district).toBe('昆山市');
    expect(row.detail).toBe('前进西路1000号');
  });

  it('遇到重名区县时标为低可信并提示补充省市', () => {
    const parseAddressLine = getParser();
    const row = parseAddressLine('朝阳区建国路88号');

    expect(row.district).toBe('朝阳区');
    expect(row.confidence).toBe('low');
    expect(row.notes.join(' ')).toContain('补充省市');
  });

  it('规范化重复空格和全角标点', () => {
    expect(addressTool).toHaveProperty('normalizeAddressText');
    expect(addressTool.normalizeAddressText('  广东省， 深圳市　南山区  科苑路；15号  ')).toBe(
      '广东省 深圳市 南山区 科苑路;15号'
    );
  });

  it('批量解析时忽略空行并保留原始地址', () => {
    expect(addressTool).toHaveProperty('parseAddressBatch');
    const rows = addressTool.parseAddressBatch('\n北京市朝阳区建国路88号\n   \n上海市浦东新区世纪大道1号\n');

    expect(rows).toHaveLength(2);
    expect(rows[0].original).toBe('北京市朝阳区建国路88号');
    expect(rows[1].province).toBe('上海市');
  });

  it('导出 UTF-8 CSV 时保持表头稳定并转义逗号和换行', () => {
    expect(addressTool).toHaveProperty('exportParsedAddressesToCsv');
    const parseAddressLine = getParser();
    const row = parseAddressLine('广东省深圳市南山区科苑路,15号\nA座');
    const csv = addressTool.exportParsedAddressesToCsv([row]);

    expect(csv.split('\n')[0]).toBe(
      '原始地址,规范化地址,省,省代码,市,市代码,区县,区县代码,详细地址,邮编,可信度,提示信息'
    );
    expect(csv).toContain('"科苑路,15号 A座"');
  });
});
