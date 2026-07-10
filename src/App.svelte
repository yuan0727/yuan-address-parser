<script lang="ts">
  import {
    exportParsedAddressesToCsv,
    parseAddressBatch,
    type AddressConfidence,
    type ParsedAddress
  } from './lib/core/tool';

  const exampleInput = [
    '广东省深圳市南山区科技园科苑路15号',
    '杭州市西湖区文三路90号',
    '北京市朝阳区建国路88号',
    '江苏省苏州市昆山市前进西路1000号',
    '朝阳区建国路88号'
  ].join('\n');

  const confidenceLabel: Record<AddressConfidence, string> = {
    high: '高',
    medium: '中',
    low: '低',
    none: '未识别'
  };

  let input = $state('');
  let statusMessage = $state('');
  let rows = $derived(parseAddressBatch(input));
  let csvText = $derived(exportParsedAddressesToCsv(rows));
  let parsedCount = $derived(rows.filter((row) => row.confidence !== 'none').length);
  let ambiguousCount = $derived(rows.filter((row) => row.confidence === 'low' || row.confidence === 'none').length);

  function fillExample() {
    input = exampleInput;
    statusMessage = '已填入示例地址';
  }

  function clearInput() {
    input = '';
    statusMessage = '已清空';
  }

  async function copyCsv() {
    if (!rows.length) return;

    try {
      await navigator.clipboard.writeText(csvText);
      statusMessage = `已复制 ${rows.length} 行 CSV`;
    } catch {
      statusMessage = '复制失败，请手动选择结果';
    }
  }

  function downloadCsv() {
    if (!rows.length) return;

    const blob = new Blob([`\uFEFF${csvText}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '中文地址拆分结果.csv';
    link.click();
    URL.revokeObjectURL(url);
    statusMessage = `已生成 ${rows.length} 行 CSV`;
  }

  function rowTitle(row: ParsedAddress) {
    return row.notes.length ? row.notes.join('；') : '已识别';
  }
</script>

<main class="app-shell">
  <section class="workspace" aria-label="中文地址拆分清洗器">
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">Y</span>
        <div>
          <p class="eyebrow">Yuan Tools</p>
          <h1>中文地址拆分清洗器</h1>
          <p class="subtitle">本地拆分省、市、区县、详细地址和行政区常用邮编</p>
        </div>
      </div>
      <div class="top-actions" aria-label="工具操作">
        <button type="button" onclick={fillExample}>示例</button>
        <button type="button" onclick={clearInput} disabled={!input}>清空</button>
        <button class="primary" type="button" onclick={downloadCsv} disabled={!rows.length}>下载 CSV</button>
      </div>
    </header>

    <div class="tool-layout">
      <section class="panel input-panel" aria-label="地址输入">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Input</p>
            <h2>地址文本</h2>
          </div>
          <span class="counter">{rows.length} 行</span>
        </div>

        <label for="address-input">粘贴地址</label>
        <textarea
          id="address-input"
          bind:value={input}
          spellcheck="false"
          placeholder="广东省深圳市南山区科技园科苑路15号&#10;杭州市西湖区文三路90号&#10;北京市朝阳区建国路88号"
        ></textarea>

        <div class="input-actions">
          <button type="button" onclick={copyCsv} disabled={!rows.length}>复制 CSV</button>
          <p class="field-note">邮编为行政区常用参考值，提交或寄送前请按目标系统复核。</p>
        </div>
      </section>

      <section class="panel result-panel" aria-label="拆分结果">
        <div class="panel-head">
          <div>
            <p class="eyebrow">Result</p>
            <h2>拆分结果</h2>
          </div>
          <div class="stats" aria-label="处理统计">
            <span>{parsedCount} 已识别</span>
            <span>{ambiguousCount} 待复核</span>
          </div>
        </div>

        {#if rows.length}
          <div class="table-wrap" role="region" aria-label="地址拆分结果表格">
            <table>
              <thead>
                <tr>
                  <th>原始地址</th>
                  <th>省</th>
                  <th>市</th>
                  <th>区县</th>
                  <th>详细地址</th>
                  <th>邮编</th>
                  <th>可信度</th>
                  <th>提示</th>
                </tr>
              </thead>
              <tbody>
                {#each rows as row, index (`${row.original}-${index}`)}
                  <tr>
                    <td class="original-cell">{row.original || `第 ${index + 1} 行`}</td>
                    <td>{row.province || '-'}</td>
                    <td>{row.city || '-'}</td>
                    <td>{row.district || '-'}</td>
                    <td class="detail-cell">{row.detail || '-'}</td>
                    <td class="mono">{row.postcode || '-'}</td>
                    <td>
                      <span class:low={row.confidence === 'low' || row.confidence === 'none'} class="confidence">
                        {confidenceLabel[row.confidence]}
                      </span>
                    </td>
                    <td class="notes-cell" title={rowTitle(row)}>{row.notes.join('；') || '已识别'}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <div class="empty-state" role="status">
            <strong>等待地址文本</strong>
            <span>结果会显示为可复制、可下载的表格字段。</span>
          </div>
        {/if}

        <p class="status-line" aria-live="polite">{statusMessage}</p>
      </section>
    </div>
  </section>
</main>
