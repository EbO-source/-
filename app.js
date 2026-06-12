/**
 * 拼豆图纸生成器 - 核心逻辑
 * 图像加载 → 降采样 → 颜色匹配 → 图纸渲染 → 图例生成 → 下载
 */

(function () {
  "use strict";

  // ═══════════ DOM 引用 ═══════════
  const uploadZone = document.getElementById("uploadZone");
  const fileInput = document.getElementById("fileInput");
  const previewRow = document.getElementById("previewRow");
  const previewImg = document.getElementById("previewImg");
  const previewInfo = document.getElementById("previewInfo");
  const generateBtn = document.getElementById("generateBtn");
  const resetBtn = document.getElementById("resetBtn");
  const loading = document.getElementById("loading");
  const resultCard = document.getElementById("resultCard");
  const legendCard = document.getElementById("legendCard");
  const patternCanvas = document.getElementById("patternCanvas");
  const patternContainer = document.getElementById("patternContainer");
  const gridInfo = document.getElementById("gridInfo");
  const downloadBtn = document.getElementById("downloadBtn");
  const legendBody = document.getElementById("legendBody");
  const legendSummary = document.getElementById("legendSummary");

  const gridWidthSel = document.getElementById("gridWidth");
  const gridHeightSel = document.getElementById("gridHeight");
  const colorLimitSel = document.getElementById("colorLimit");
  const beadSizeSel = document.getElementById("beadSize");

  // 缩放控件
  const patternWrapper = document.getElementById("patternWrapper");
  const zoomControls = document.getElementById("zoomControls");
  const zoomSlider = document.getElementById("zoomSlider");
  const zoomLabel = document.getElementById("zoomLabel");
  const zoomOutBtn = document.getElementById("zoomOutBtn");
  const zoomInBtn = document.getElementById("zoomInBtn");
  const zoomFitBtn = document.getElementById("zoomFitBtn");
  const zoomResetBtn = document.getElementById("zoomResetBtn");

  // ═══════════ 状态 ═══════════
  let sourceImage = null;
  let sourceFileName = "";
  let patternData = null;
  let baseTotalW = 0; // 图纸原始像素宽度（CSS 像素）
  let baseTotalH = 0; // 图纸原始像素高度
  let currentZoom = 1.0; // 当前缩放比例

  // ═══════════ 上传处理 ═══════════
  uploadZone.addEventListener("click", (e) => {
    if (e.target !== fileInput) fileInput.click();
  });

  uploadZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadZone.classList.add("drag-over");
  });

  uploadZone.addEventListener("dragleave", () => {
    uploadZone.classList.remove("drag-over");
  });

  uploadZone.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadZone.classList.remove("drag-over");
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFile(files[0]);
  });

  fileInput.addEventListener("change", () => {
    if (fileInput.files.length > 0) handleFile(fileInput.files[0]);
  });

  /** 处理上传文件 */
  function handleFile(file) {
    if (!file.type.match(/^image\/(jpeg|png|webp)$/)) {
      alert("请上传 JPG / PNG / WebP 格式的图片哦~ 📸");
      return;
    }

    sourceFileName = file.name.replace(/\.[^.]+$/, "");

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        sourceImage = img;
        showPreview(img, file);
      };
      img.onerror = () => {
        alert("图片加载失败，请换一张试试~ 😢");
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  }

  /** 显示预览 */
  function showPreview(img, file) {
    previewImg.src = img.src;
    previewRow.style.display = "flex";
    const sizeMB = (file.size / 1024 / 1024).toFixed(1);
    previewInfo.innerHTML = `
      <strong>${file.name}</strong><br>
      尺寸：${img.width} × ${img.height} px<br>
      大小：${sizeMB} MB
    `;
    generateBtn.disabled = false;
    resetBtn.style.display = "inline-flex";
    uploadZone.querySelector(".upload-text").innerHTML =
      "拖拽图片到此处，或 <strong>点击更换</strong>";
  }

  // 重置
  resetBtn.addEventListener("click", () => {
    sourceImage = null;
    sourceFileName = "";
    patternData = null;
    previewRow.style.display = "none";
    previewImg.src = "";
    previewInfo.innerHTML = "";
    generateBtn.disabled = true;
    resetBtn.style.display = "none";
    resultCard.style.display = "none";
    legendCard.style.display = "none";
    downloadBtn.style.display = "none";
    zoomControls.style.display = "none";
    baseTotalW = 0;
    baseTotalH = 0;
    currentZoom = 1.0;
    uploadZone.querySelector(".upload-text").innerHTML =
      "拖拽图片到此处，或 <strong>点击选择</strong>";
    fileInput.value = "";
  });

  // ═══════════ 生成图纸 ═══════════
  generateBtn.addEventListener("click", () => {
    if (!sourceImage) {
      alert("请先上传一张照片哦~ 📸");
      return;
    }
    generatePattern();
  });

  /** 主流程：生成拼豆图纸 */
  function generatePattern() {
    loading.classList.add("active");
    resultCard.style.display = "none";
    legendCard.style.display = "none";
    downloadBtn.style.display = "none";

    // 用 setTimeout 让 loading 动画有机会渲染
    setTimeout(() => {
      try {
        const gridW = parseInt(gridWidthSel.value);
        const gridH = parseInt(gridHeightSel.value);
        const colorLimit = parseInt(colorLimitSel.value);
        const beadSize = parseInt(beadSizeSel.value);

        // 1. 降采样
        const pixels = downsampleImage(sourceImage, gridW, gridH);

        // 2. 颜色匹配
        let grid = matchColors(pixels, gridW, gridH);

        // 3. 颜色限制（可选）
        if (colorLimit > 0) {
          grid = limitColors(grid, colorLimit);
        }

        // 4. 统计颜色
        const colorCounts = countColors(grid);

        // 5. 保存结果
        patternData = { grid, cols: gridW, rows: gridH, colorCounts };

        // 6. 渲染图纸
        renderPattern(grid, gridW, gridH, beadSize);

        // 7. 渲染图例
        renderLegend(colorCounts, gridW, gridH);

        // 8. 显示结果
        resultCard.style.display = "";
        legendCard.style.display = "";
        downloadBtn.style.display = "inline-flex";

        loading.classList.remove("active");

        // 滚动到结果
        resultCard.scrollIntoView({ behavior: "smooth", block: "center" });
      } catch (err) {
        loading.classList.remove("active");
        console.error(err);
        alert("生成图纸时出错了：" + err.message + "\n请换一张图片试试~ 😢");
      }
    }, 80);
  }

  // ═══════════ 图像降采样 ═══════════
  /**
   * 将图片等比缩放、居中裁剪到目标网格尺寸
   * 返回二维数组 pixels[row][col] = {r, g, b}
   */
  function downsampleImage(img, cols, rows) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");

    // 计算裁剪区域（居中裁剪到目标比例）
    const targetRatio = cols / rows;
    const imgRatio = img.width / img.height;

    let sx, sy, sw, sh;
    if (imgRatio > targetRatio) {
      // 图片更宽 → 裁左右
      sh = img.height;
      sw = img.height * targetRatio;
      sx = (img.width - sw) / 2;
      sy = 0;
    } else {
      // 图片更高 → 裁上下
      sw = img.width;
      sh = img.width / targetRatio;
      sx = 0;
      sy = (img.height - sh) / 2;
    }

    // 绘制裁剪后的图像到目标尺寸
    canvas.width = cols;
    canvas.height = rows;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);

    // 读取像素数据
    const imageData = ctx.getImageData(0, 0, cols, rows);
    const data = imageData.data;
    const pixels = [];

    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const idx = (y * cols + x) * 4;
        row.push({
          r: data[idx],
          g: data[idx + 1],
          b: data[idx + 2],
          a: data[idx + 3],
        });
      }
      pixels.push(row);
    }

    return pixels;
  }

  // ═══════════ 颜色匹配 ═══════════
  /**
   * 将每个像素匹配到最近的拼豆颜色
   * 使用 RGB 欧几里得距离
   * 返回 grid[row][col] = {r,g,b, brand,code,name, origR,origG,origB }
   */
  function matchColors(pixels, cols, rows) {
    const grid = [];
    const cache = new Map(); // 缓存颜色匹配结果

    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const p = pixels[y][x];

        // 透明/半透明像素 → 强制白色
        if (p.a < 128) {
          const white = findNearestBead(255, 255, 255, cache);
          row.push({
            r: white.r, g: white.g, b: white.b,
            brand: white.brand, code: white.code, name: white.name,
            origR: p.r, origG: p.g, origB: p.b,
          });
          continue;
        }

        const bead = findNearestBead(p.r, p.g, p.b, cache);
        row.push({
          r: bead.r, g: bead.g, b: bead.b,
          brand: bead.brand, code: bead.code, name: bead.name,
          origR: p.r, origG: p.g, origB: p.b,
        });
      }
      grid.push(row);
    }

    return grid;
  }

  /** 在 BEAD_PALETTE 中查找最近的颜色（带缓存） */
  function findNearestBead(r, g, b, cache) {
    const key = `${r},${g},${b}`;
    if (cache.has(key)) return cache.get(key);

    let best = BEAD_PALETTE[0];
    let bestDist = Infinity;

    for (let i = 0; i < BEAD_PALETTE.length; i++) {
      const bead = BEAD_PALETTE[i];
      const dr = r - bead.r;
      const dg = g - bead.g;
      const db = b - bead.b;
      const dist = dr * dr + dg * dg + db * db; // 平方距离，避免 sqrt
      if (dist < bestDist) {
        bestDist = dist;
        best = bead;
      }
    }

    cache.set(key, best);
    return best;
  }

  // ═══════════ 颜色限制 ═══════════
  /**
   * 限制颜色数量：只保留使用频率最高的 N 种颜色，
   * 其余像素重新匹配到保留的颜色中
   */
  function limitColors(grid, limit) {
    // 统计当前颜色频率
    const freq = new Map();
    for (const row of grid) {
      for (const cell of row) {
        const key = cell.code;
        freq.set(key, (freq.get(key) || 0) + 1);
      }
    }

    // 按频率排序，取前 N
    const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
    const keepCodes = new Set(sorted.slice(0, limit).map((e) => e[0]));

    // 构建限制后的色板
    const limitedPalette = BEAD_PALETTE.filter((b) => keepCodes.has(b.code));
    // 如果某颜色不在色板中（理论上不会），回退到全色板
    const palette = limitedPalette.length > 0 ? limitedPalette : BEAD_PALETTE;

    // 重新匹配
    const cache = new Map();
    for (const row of grid) {
      for (const cell of row) {
        if (keepCodes.has(cell.code)) continue; // 已在保留列表中
        const bead = findNearestInPalette(cell.origR, cell.origG, cell.origB, palette, cache);
        cell.r = bead.r; cell.g = bead.g; cell.b = bead.b;
        cell.brand = bead.brand; cell.code = bead.code; cell.name = bead.name;
      }
    }

    return grid;
  }

  function findNearestInPalette(r, g, b, palette, cache) {
    const key = `${r},${g},${b}`;
    if (cache.has(key)) return cache.get(key);

    let best = palette[0];
    let bestDist = Infinity;
    for (const bead of palette) {
      const dr = r - bead.r;
      const dg = g - bead.g;
      const db = b - bead.b;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = bead;
      }
    }
    cache.set(key, best);
    return best;
  }

  // ═══════════ 统计颜色 ═══════════
  function countColors(grid) {
    const map = new Map();
    for (const row of grid) {
      for (const cell of row) {
        const key = cell.code;
        if (map.has(key)) {
          map.get(key).count++;
        } else {
          map.set(key, {
            brand: cell.brand,
            code: cell.code,
            name: cell.name,
            r: cell.r,
            g: cell.g,
            b: cell.b,
            count: 1,
          });
        }
      }
    }
    // 按数量降序排列
    return [...map.values()].sort((a, b) => b.count - a.count);
  }

  // ═══════════ 渲染图纸 ═══════════
  function renderPattern(grid, cols, rows, beadSize) {
    const gap = Math.max(2, Math.floor(beadSize * 0.18));
    const cellSize = beadSize;
    const totalW = cols * (cellSize + gap) + gap;
    const totalH = rows * (cellSize + gap) + gap;

    // 高 DPI 渲染：用屏幕像素比放大内部分辨率
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    patternCanvas.width = totalW * dpr;
    patternCanvas.height = totalH * dpr;

    const ctx = patternCanvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // 底板背景
    ctx.fillStyle = "#e8e4df";
    ctx.fillRect(0, 0, totalW, totalH);

    // 底板网格圆
    ctx.fillStyle = "#ddd9d4";
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = gap + x * (cellSize + gap);
        const py = gap + y * (cellSize + gap);
        ctx.beginPath();
        ctx.arc(px + cellSize / 2, py + cellSize / 2, cellSize / 2 + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 绘制每个豆子
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = grid[y][x];
        const cx = gap + x * (cellSize + gap);
        const cy = gap + y * (cellSize + gap);
        drawBead(ctx, cx, cy, cellSize, cell.r, cell.g, cell.b, cell.code, beadSize);
      }
    }

    // 存储基准尺寸，初始化缩放
    baseTotalW = totalW;
    baseTotalH = totalH;
    currentZoom = 1.0;
    applyZoom(currentZoom);

    // 重置缩放滑块
    zoomSlider.value = 100;
    zoomLabel.textContent = "100%";
    zoomControls.style.display = "flex";

    // 网格信息
    const totalBeads = cols * rows;
    const uniqueColors = countColors(grid).length;
    gridInfo.innerHTML = `
      <span>网格：<strong>${cols} × ${rows}</strong></span>
      <span>总豆数：<strong>${totalBeads}</strong></span>
      <span>颜色数：<strong>${uniqueColors}</strong></span>
    `;
  }

  /** 应用缩放：只改 CSS 尺寸，canvas 内部高 DPI 分辨率不变 */
  function applyZoom(zoom) {
    currentZoom = zoom;
    patternCanvas.style.width = (baseTotalW * zoom) + "px";
    patternCanvas.style.height = (baseTotalH * zoom) + "px";
    zoomSlider.value = Math.round(zoom * 100);
    zoomLabel.textContent = Math.round(zoom * 100) + "%";
  }

  // ═══════════ 缩放事件 ═══════════
  zoomSlider.addEventListener("input", () => {
    applyZoom(parseInt(zoomSlider.value) / 100);
  });

  zoomOutBtn.addEventListener("click", () => {
    const newZoom = Math.max(0.4, currentZoom - 0.1);
    applyZoom(Math.round(newZoom * 10) / 10);
  });

  zoomInBtn.addEventListener("click", () => {
    const newZoom = Math.min(2.5, currentZoom + 0.15);
    applyZoom(Math.round(newZoom * 10) / 10);
  });

  zoomFitBtn.addEventListener("click", () => {
    // 适应屏幕宽度
    const wrapperW = patternWrapper.clientWidth - 20;
    const fitZoom = Math.min(1.0, wrapperW / baseTotalW);
    applyZoom(Math.round(fitZoom * 20) / 20);
  });

  zoomResetBtn.addEventListener("click", () => {
    applyZoom(1.0);
  });

  // 鼠标滚轮缩放
  patternWrapper.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return; // 需要按 Ctrl 才触发缩放
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    const newZoom = Math.max(0.4, Math.min(2.5, currentZoom + delta));
    applyZoom(Math.round(newZoom * 100) / 100);
  }, { passive: false });

  /** 绘制单个拼豆 — 圆形 + 中孔 + 立体高光 + 色号标注 */
  function drawBead(ctx, x, y, size, r, g, b, code, displaySize) {
    const s = size;
    const cx = x + s / 2;  // 圆心
    const cy = y + s / 2;
    const radius = s / 2;

    // 保存上下文
    ctx.save();

    // 裁切区域（圆形，防止内容溢出）
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // --- 底部阴影 ---
    ctx.fillStyle = "rgba(0,0,0,0.15)";
    ctx.beginPath();
    ctx.arc(cx + 0.5, cy + 0.8, radius, 0, Math.PI * 2);
    ctx.fill();

    // --- 主体填充 ---
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.3, 0, Math.PI * 2);
    ctx.fill();

    // --- 立体渐变（左上亮 → 右下暗） ---
    const grad = ctx.createRadialGradient(cx - s * 0.25, cy - s * 0.3, s * 0.05, cx, cy, radius);
    grad.addColorStop(0, "rgba(255,255,255,0.45)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.12)");
    grad.addColorStop(0.7, "rgba(0,0,0,0.05)");
    grad.addColorStop(1, "rgba(0,0,0,0.18)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.3, 0, Math.PI * 2);
    ctx.fill();

    // --- 边缘高光环 ---
    ctx.strokeStyle = "rgba(255,255,255,0.25)";
    ctx.lineWidth = Math.max(0.5, s * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.5, -Math.PI * 0.65, Math.PI * 0.15);
    ctx.stroke();

    // --- 中孔（模拟真实豆子套钉子的孔） ---
    const holeRadius = Math.max(1.5, s * 0.18);
    // 孔的外阴影
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.arc(cx + 0.3, cy + 0.3, holeRadius, 0, Math.PI * 2);
    ctx.fill();
    // 孔的主体
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.arc(cx, cy, holeRadius, 0, Math.PI * 2);
    ctx.fill();
    // 孔内侧高光（模拟塑料管壁）
    ctx.fillStyle = "rgba(255,255,255,0.2)";
    ctx.beginPath();
    ctx.arc(cx - holeRadius * 0.2, cy - holeRadius * 0.25, holeRadius * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // --- 色号标注 ---
    if (displaySize >= 14) {
      const fontSize = Math.max(5, s * 0.42);
      ctx.font = `bold ${fontSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // 根据背景亮度选文字颜色
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum > 155) {
        // 亮色背景 → 深色文字 + 浅色描边提升可读性
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = Math.max(1.5, fontSize * 0.35);
        ctx.strokeText(code, cx, cy);
        ctx.fillStyle = "rgba(50,30,40,0.9)";
      } else if (lum > 100) {
        // 中等亮度 → 白色文字
        ctx.strokeStyle = "rgba(0,0,0,0.3)";
        ctx.lineWidth = Math.max(1.5, fontSize * 0.35);
        ctx.strokeText(code, cx, cy);
        ctx.fillStyle = "#fff";
      } else {
        // 暗色背景 → 白色文字 + 暗色描边
        ctx.strokeStyle = "rgba(0,0,0,0.4)";
        ctx.lineWidth = Math.max(1.5, fontSize * 0.35);
        ctx.strokeText(code, cx, cy);
        ctx.fillStyle = "#fff";
      }
      ctx.fillText(code, cx, cy);
    }

    // --- 整体边框 ---
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    ctx.lineWidth = 0.4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  /** Canvas 圆角矩形辅助函数（图例等处使用） */
  function roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // ═══════════ 渲染图例 ═══════════
  function renderLegend(colorCounts, cols, rows) {
    legendBody.innerHTML = "";

    const totalBeads = cols * rows;

    colorCounts.forEach((c) => {
      const tr = document.createElement("tr");
      const pct = ((c.count / totalBeads) * 100).toFixed(1);
      tr.innerHTML = `
        <td>
          <span class="legend-swatch" style="background:rgb(${c.r},${c.g},${c.b})"></span>
        </td>
        <td>${c.brand}</td>
        <td><strong>${c.code}</strong></td>
        <td>${c.name}</td>
        <td><span class="legend-count">${c.count}</span> <small style="color:#999;">(${pct}%)</small></td>
      `;
      legendBody.appendChild(tr);
    });

    legendSummary.innerHTML = `
      <span>共使用 <strong>${colorCounts.length}</strong> 种颜色</span>
      <span>总豆数：<strong>${totalBeads}</strong></span>
      <span>最常用色：<strong>${colorCounts[0].name} (${colorCounts[0].code})</strong></span>
    `;
  }

  // ═══════════ 下载图纸 ═══════════
  downloadBtn.addEventListener("click", () => {
    if (!patternData) return;

    const { grid, cols, rows, colorCounts } = patternData;
    // 下载时用稍大的豆子尺寸 + 2x DPR，确保打印清晰
    const screenBeadSize = parseInt(beadSizeSel.value);
    const beadSize = Math.max(18, screenBeadSize);
    const gap = Math.max(2, Math.floor(beadSize * 0.18));
    const cellSize = beadSize;
    const patternW = cols * (cellSize + gap) + gap;
    const patternH = rows * (cellSize + gap) + gap;

    // 高 DPI 导出
    const exportDpr = 2;

    // 图例区域参数
    const legendItemH = 28;
    const legendPadding = 20;
    const legendTitleH = 36;
    const legendW = Math.max(480, patternW);
    const legendH = legendTitleH + colorCounts.length * legendItemH + legendPadding * 2;

    // 合并画布（2x DPR 高清导出）
    const totalW = Math.max(patternW, legendW);
    const totalH = patternH + 20 + legendH;
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = totalW * exportDpr;
    exportCanvas.height = totalH * exportDpr;
    const ctx = exportCanvas.getContext("2d");
    ctx.scale(exportDpr, exportDpr);

    // 白色背景
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, totalW, totalH);

    // 标题
    ctx.fillStyle = "#d81b60";
    ctx.font = "bold 18px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("🌸 拼豆图纸 · " + sourceFileName, totalW / 2, 26);

    // 绘制图纸（居中）
    const patternX = (totalW - patternW) / 2;
    const patternY = 40;

    // 底板背景
    ctx.fillStyle = "#e8e4df";
    ctx.fillRect(patternX, patternY, patternW, patternH);
    // 底板网格圆
    ctx.fillStyle = "#ddd9d4";
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const px = patternX + gap + x * (cellSize + gap);
        const py = patternY + gap + y * (cellSize + gap);
        ctx.beginPath();
        ctx.arc(px + cellSize / 2, py + cellSize / 2, cellSize / 2 + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = grid[y][x];
        const cx = patternX + gap + x * (cellSize + gap);
        const cy = patternY + gap + y * (cellSize + gap);
        drawBead(ctx, cx, cy, cellSize, cell.r, cell.g, cell.b, cell.code, beadSize);
      }
    }

    // 图例
    const legendX = (totalW - legendW) / 2;
    const legendY = patternY + patternH + 20;

    // 图例背景
    ctx.fillStyle = "#fafafa";
    ctx.beginPath();
    roundRect(ctx, legendX, legendY, legendW, legendH, 10);
    ctx.fill();
    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 1;
    ctx.beginPath();
    roundRect(ctx, legendX, legendY, legendW, legendH, 10);
    ctx.stroke();

    // 图例标题
    ctx.fillStyle = "#d81b60";
    ctx.font = "bold 14px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("📋 颜色图例  ·  " + cols + "×" + rows + "  ·  " + (cols * rows) + " 颗豆  ·  " + colorCounts.length + " 种颜色", legendX + legendPadding, legendY + 28);

    // 图例条目
    colorCounts.forEach((c, i) => {
      const iy = legendY + legendTitleH + i * legendItemH;

      // 色块
      ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
      ctx.beginPath();
      roundRect(ctx, legendX + legendPadding, iy + 2, 22, 22, 4);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.15)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      roundRect(ctx, legendX + legendPadding, iy + 2, 22, 22, 4);
      ctx.stroke();

      // 文字
      ctx.fillStyle = "#333";
      ctx.font = "12px 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(`${c.brand}  ${c.code}  ${c.name}`, legendX + legendPadding + 32, iy + 18);

      // 数量
      ctx.fillStyle = "#d81b60";
      ctx.font = "bold 12px 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(`×${c.count}`, legendX + legendW - legendPadding, iy + 18);
    });

    // 底部文字
    ctx.fillStyle = "#999";
    ctx.font = "10px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Made with ❤ for 宝宝的拼豆手作时光", totalW / 2, legendY + legendH + 18);

    // 触发下载
    const link = document.createElement("a");
    link.download = `拼豆图纸_${sourceFileName}_${cols}x${rows}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();

    // 清理
    exportCanvas.remove();
  });

  // ═══════════ 键盘快捷键 ═══════════
  document.addEventListener("keydown", (e) => {
    // Ctrl+Enter 快速生成
    if (e.ctrlKey && e.key === "Enter" && sourceImage && !generateBtn.disabled) {
      e.preventDefault();
      generatePattern();
    }
  });

  console.log("🌸 拼豆图纸生成器已就绪！");
  console.log("   - 拖拽或点击上传照片");
  console.log("   - 调整网格尺寸和颜色限制");
  console.log("   - 点击「生成图纸」按钮");
  console.log("   - Ctrl+Enter 快捷生成");
  console.log("   色库已加载 " + BEAD_PALETTE.length + " 种拼豆颜色");
})();
