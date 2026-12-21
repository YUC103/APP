/* =========================================================
   GuardKid Pin｜兒童安全定位別針－家長端 App 互動邏輯
   ========================================================= */

(() => {
  "use strict";

  const WAYPOINTS = [
    {
      name: "大安國民小學",
      address: "台北市大安區臥龍街129號（大安國小校區）",
      lat: 25.0268,
      lng: 121.5436,
      simX: 49,
      simY: 28,
      statusText: "位於安全區域內",
      statusType: "safe",
      method: "GPS + 校區定位",
      inSafeZone: true
    },
    {
      name: "溫馨安親班",
      address: "台北市大安區和平東路二段265巷（溫馨安親班）",
      lat: 25.0246,
      lng: 121.5468,
      simX: 78,
      simY: 25,
      statusText: "位於安親班安全區",
      statusType: "safe",
      method: "GPS + Wi-Fi 定位",
      inSafeZone: true
    },
    {
      name: "小安的家（住家）",
      address: "台北市大安區和平東路二段118巷（住家社區）",
      lat: 25.0232,
      lng: 121.5419,
      simX: 49,
      simY: 84,
      statusText: "已安全返家",
      statusType: "safe",
      method: "Wi-Fi + GPS 定位",
      inSafeZone: true
    },
    {
      name: "捷運科技大樓站周邊",
      address: "台北市大安區復興南路二段235號（移動中）",
      lat: 25.0261,
      lng: 121.5434,
      simX: 19,
      simY: 55,
      statusText: "正常步行移動中",
      statusType: "moving",
      method: "4G + GPS 追蹤",
      inSafeZone: false
    }
  ];

  const PAGE_META = {
    home: { title: "即時定位", subtitle: "Google 地圖定位模擬與別針即時狀態" },
    history: { title: "定位紀錄", subtitle: "時間軸呈現位置更新與警報紀錄" },
    alert: { title: "緊急警報中心", subtitle: "二段式警報機制：誤觸預警與正式警報" },
    device: { title: "別針資訊", subtitle: "定位別針電量管理與低電量警示模擬" },
    contacts: { title: "兒童資料卡", subtitle: "孩童基本識別資料與協尋特徵" }
  };

  const state = {
    currentPage: "home",
    waypointIndex: 0,
    location: { ...WAYPOINTS[0], lastUpdated: new Date() },
    mapMode: "embed", // 'embed' (Google Maps iframe) | 'sim' (Google Maps style simulated layer)
    safeZoneRadiusKm: 1,
    notifyOnlyMode: true,
    frequentBaseIndex: 0,
    simOffsetKm: 0,
    wasOutOfZone: false,

    device: {
      battery: 82,
      online: true
    },

    alert: {
      stage: 0, // 0 = normal, 1 = Stage 1 (misclick warning), 2 = Stage 2 (formal emergency)
      triggeredAt: null,
      elapsedSeconds: 0,
      timerId: null,
      logs: [
        {
          id: 1,
          type: "resolved",
          title: "別針安全檢測完成",
          time: "08:00:00",
          detail: "二段式按鈕感測與 4G 推播通道正常"
        }
      ]
    },

    historyFilter: "all",
    history: [
      {
        id: 104,
        time: "14:25",
        title: "安全區域定位更新 · 大安國小",
        address: "台北市大安區臥龍街129號（大安國小校區）",
        type: "safe",
        statusLabel: "安全區域內",
        waypointIndex: 0
      },
      {
        id: 103,
        time: "12:10",
        title: "校區靜止狀態確認",
        address: "台北市大安區臥龍街129號（二年甲班教室）",
        type: "safe",
        statusLabel: "正常停留",
        waypointIndex: 0
      },
      {
        id: 102,
        time: "07:58",
        title: "進入大安國小安全圍欄",
        address: "台北市大安區臥龍街129號（校門口）",
        type: "safe",
        statusLabel: "已進校",
        waypointIndex: 0
      },
      {
        id: 101,
        time: "07:42",
        title: "步行前往學校途中",
        address: "台北市大安區復興南路二段（科技大樓站旁）",
        type: "moving",
        statusLabel: "移動中",
        waypointIndex: 3
      }
    ],

    notifications: [
      { id: 1, time: "14:25", title: "定位同步正常", desc: "林小安目前位於大安國小安全區域內。", level: "info" },
      { id: 2, time: "07:58", title: "安全抵達學校", desc: "定位別針已偵測進入大安國小安全圍欄。", level: "safe" }
    ]
  };

  let callTimerId = null;

  // ==================== HELPERS ====================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function formatTimeHMS(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  }

  function formatTimeHM(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function formatDuration(sec) {
    return `${pad2(Math.floor(sec / 60))}:${pad2(sec % 60)}`;
  }

  function createChildAvatarSVG() {
    return `
      <svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
        <rect width="100" height="100" fill="#DBEAFE"/>
        <circle cx="50" cy="94" r="34" fill="#0F294A"/>
        <path d="M36 66 L50 76 L64 66" fill="#0EA5E9"/>
        <rect x="43" y="54" width="14" height="14" rx="6" fill="#FCD5B5"/>
        <circle cx="50" cy="43" r="21" fill="#FDE2C8"/>
        <path d="M28 40 C26 30 35 20 50 20 C65 20 74 30 72 40 C68 33 60 28 50 28 C40 28 32 33 28 40 Z" fill="#0F172A"/>
        <circle cx="42" cy="44" r="2.6" fill="#0F172A"/>
        <circle cx="58" cy="44" r="2.6" fill="#0F172A"/>
        <circle cx="37" cy="49" r="3.2" fill="#FCA5A5" opacity="0.5"/>
        <circle cx="63" cy="49" r="3.2" fill="#FCA5A5" opacity="0.5"/>
        <path d="M44 52 Q50 57 56 52" stroke="#9A3412" stroke-width="2.4" stroke-linecap="round" fill="none"/>
      </svg>
    `;
  }

  function showToast(title, message, type = "info") {
    const container = $("#toast-container");
    const icons = { info: "ℹ️", success: "✅", warn: "⚠️", danger: "🚨" };
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <div class="toast-icon">${icons[type] || "🔔"}</div>
      <div>
        <div class="toast-title">${title}</div>
        <div class="toast-msg">${message}</div>
      </div>
    `;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(-6px)";
      toast.style.transition = "all 0.22s ease";
      setTimeout(() => toast.remove(), 230);
    }, 4000);
  }

  function addNotification(title, desc, level = "info") {
    state.notifications.unshift({
      id: Date.now(),
      time: formatTimeHM(new Date()),
      title,
      desc,
      level
    });
    if (state.notifications.length > 20) state.notifications.pop();
    $("#notify-dot").classList.remove("hidden");
  }

  function copyText(text, successMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("已複製", successMsg, "success"),
        () => fallbackCopy(text, successMsg)
      );
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("已複製", successMsg, "success");
    } catch (_) {
      showToast("複製失敗", text, "warn");
    }
    ta.remove();
  }

  // ==================== NAVIGATION ====================
  function navigateTo(pageId) {
    if (!PAGE_META[pageId]) return;
    state.currentPage = pageId;

    $$(".page-view").forEach((view) => {
      view.classList.toggle("active", view.id === `page-${pageId}`);
    });

    $$(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.page === pageId);
    });

    $$(".bottom-nav-item, .bottom-nav-center-sos").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.page === pageId);
    });

    $("#topbar-page-title").textContent = PAGE_META[pageId].title;
    $("#topbar-page-subtitle").textContent = PAGE_META[pageId].subtitle;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function formatRadiusLabel(km) {
    return km < 1 ? `${Math.round(km * 1000)} 公尺` : `${km} 公里`;
  }

  function calcDistanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getNearestFrequentInfo(lat, lng) {
    const frequentIndices = [0, 1, 2]; // 大安國小、溫馨安親班、小安的家
    let best = { idx: 0, name: WAYPOINTS[0].name, distanceKm: 0 };
    let minD = Infinity;
    frequentIndices.forEach((idx) => {
      const wp = WAYPOINTS[idx];
      const d = calcDistanceKm(lat, lng, wp.lat, wp.lng);
      if (d < minD) {
        minD = d;
        best = { idx, name: wp.name, distanceKm: d };
      }
    });
    return best;
  }

  function evaluateZoneAndNotify(sourceLabel = "") {
    const nearest = getNearestFrequentInfo(state.location.lat, state.location.lng);
    const outOfZone = nearest.distanceKm > state.safeZoneRadiusKm;
    state.location.inSafeZone = !outOfZone;

    if (outOfZone && !state.wasOutOfZone) {
      state.wasOutOfZone = true;
      const msg = `林小安目前距離常去地點「${nearest.name}」約 ${nearest.distanceKm.toFixed(2)} 公里，已超出 ${formatRadiusLabel(state.safeZoneRadiusKm)} 安全範圍。`;
      addNotification("⚠️ 離開常去安全範圍通知", msg, "warn");
      state.history.unshift({
        id: Date.now(),
        time: formatTimeHM(new Date()),
        title: `⚠️ 離開常去範圍（距 ${nearest.name} ${nearest.distanceKm.toFixed(2)} km）`,
        address: state.location.address,
        type: "alert",
        statusLabel: "超出常去範圍",
        waypointIndex: state.frequentBaseIndex
      });
      showToast("⚠️ 離開常去安全範圍！", msg, "warn");
    } else if (!outOfZone && state.wasOutOfZone) {
      state.wasOutOfZone = false;
      const msg = `林小安已回到常去地點「${nearest.name}」${formatRadiusLabel(state.safeZoneRadiusKm)} 安全範圍內。`;
      addNotification("✅ 回到常去安全範圍", msg, "safe");
      showToast("✅ 已回到常去安全範圍", msg, "success");
    } else if (outOfZone && sourceLabel) {
      showToast(
        "⚠️ 仍處於常去範圍外",
        `距離「${nearest.name}」約 ${nearest.distanceKm.toFixed(2)} 公里（安全半徑 ${formatRadiusLabel(state.safeZoneRadiusKm)}）。`,
        "warn"
      );
    }
  }

  function applySimulatedOffset(offsetKm, baseIdx = state.frequentBaseIndex) {
    state.frequentBaseIndex = baseIdx;
    state.waypointIndex = baseIdx;
    state.simOffsetKm = Number(offsetKm);
    const base = WAYPOINTS[baseIdx];
    // Move northeast proportionally (~0.0064 deg lat & 0.0070 deg lng per km)
    const newLat = Number((base.lat + state.simOffsetKm * 0.0064).toFixed(4));
    const newLng = Number((base.lng + state.simOffsetKm * 0.007).toFixed(4));
    const outOfZone = state.simOffsetKm > state.safeZoneRadiusKm;

    state.location = {
      ...base,
      lat: newLat,
      lng: newLng,
      simX: Math.min(90, Math.max(12, Math.round(base.simX + state.simOffsetKm * 14))),
      simY: Math.max(12, Math.min(88, Math.round(base.simY - state.simOffsetKm * 10))),
      address:
        state.simOffsetKm === 0
          ? base.address
          : `${base.name}外圍約 ${state.simOffsetKm.toFixed(1)} 公里處（模擬座標 ${newLat}, ${newLng}）`,
      statusText: outOfZone
        ? `已超出常去範圍 (${state.simOffsetKm.toFixed(1)} km)`
        : state.simOffsetKm === 0
        ? base.statusText
        : `常去地點附近移動 (${state.simOffsetKm.toFixed(1)} km)`,
      statusType: outOfZone ? "warn" : state.simOffsetKm > 0 ? "moving" : "safe",
      lastUpdated: new Date()
    };

    evaluateZoneAndNotify();
    renderAll();
  }

  // ==================== GOOGLE MAPS SIMULATION ====================
  function updateGoogleMapDisplay() {
    const loc = state.location;
    const frame = $("#google-map-frame");
    const simView = $("#gmap-sim-view");
    const tag = $("#map-provider-tag");
    const toggleBtn = $("#btn-toggle-map-mode");
    const radiusText = formatRadiusLabel(state.safeZoneRadiusKm);

    const latStr = loc.lat.toFixed(4);
    const lngStr = loc.lng.toFixed(4);
    $("#map-coord-display").textContent = `${latStr}° N, ${lngStr}° E`;
    $("#map-zone-status").textContent =
      state.alert.stage === 2
        ? "正式警報定位中"
        : state.alert.stage === 1
        ? "誤觸預警確認中"
        : loc.inSafeZone
        ? `安全圍欄 ${radiusText}內`
        : "已超出常去範圍";

    $("#map-zone-status").classList.toggle("out-zone", !loc.inSafeZone && state.alert.stage === 0);

    const ring = $("#gmap-geofence-ring");
    if (ring) {
      const px = state.safeZoneRadiusKm === 0.5 ? 104 : state.safeZoneRadiusKm === 2 ? 192 : 148;
      ring.style.width = `${px}px`;
      ring.style.height = `${px}px`;
    }

    $("#gmap-external-link").href = `https://www.google.com/maps?q=${latStr},${lngStr}`;

    if (state.mapMode === "embed") {
      frame.classList.remove("hidden");
      simView.classList.add("hidden");
      tag.textContent = "Google Maps 定位模擬";
      toggleBtn.textContent = "切換模擬圖層";
      const targetSrc = `https://maps.google.com/maps?q=${latStr},${lngStr}&hl=zh-TW&z=16&output=embed`;
      if (frame.getAttribute("src") !== targetSrc) {
        frame.setAttribute("src", targetSrc);
      }
    } else {
      frame.classList.add("hidden");
      simView.classList.remove("hidden");
      tag.textContent = "Google 風格模擬圖層";
      toggleBtn.textContent = "切換 Google 地圖";
      const pin = $("#gmap-child-pin");
      pin.style.left = `${loc.simX}%`;
      pin.style.top = `${loc.simY}%`;
    }
  }

  function setChildWaypoint(idx, logToTimeline = true) {
    state.waypointIndex = idx;
    if (idx <= 2) state.frequentBaseIndex = idx;
    state.simOffsetKm = 0;
    const wp = WAYPOINTS[idx];
    const jitterLat = (Math.random() - 0.5) * 0.0003;
    const jitterLng = (Math.random() - 0.5) * 0.0003;

    state.location = {
      ...wp,
      lat: Number((wp.lat + jitterLat).toFixed(4)),
      lng: Number((wp.lng + jitterLng).toFixed(4)),
      lastUpdated: new Date()
    };

    if (logToTimeline) {
      state.history.unshift({
        id: Date.now(),
        time: formatTimeHM(state.location.lastUpdated),
        title: `${wp.statusText} · ${wp.name}`,
        address: wp.address,
        type: wp.statusType === "moving" ? "moving" : "safe",
        statusLabel: wp.statusText,
        waypointIndex: idx
      });
    }

    evaluateZoneAndNotify();
    renderAll();
  }

  function refreshLocationPing() {
    if (!state.device.online) {
      showToast("別針目前離線", "請先在「別針資訊」恢復連線狀態。", "warn");
      return;
    }
    const wp = WAYPOINTS[state.waypointIndex];
    const jitterLat = (Math.random() - 0.5) * 0.0002;
    const jitterLng = (Math.random() - 0.5) * 0.0002;
    state.location.lat = Number((wp.lat + jitterLat).toFixed(4));
    state.location.lng = Number((wp.lng + jitterLng).toFixed(4));
    state.location.lastUpdated = new Date();
    renderAll();
    showToast("定位已更新", `Google 地圖座標已同步：${state.location.name}`, "success");
  }

  // ==================== TWO-STAGE EMERGENCY ALERT ====================
  function startAlertTimer() {
    if (state.alert.timerId) clearInterval(state.alert.timerId);
    state.alert.timerId = setInterval(() => {
      state.alert.elapsedSeconds += 1;
      const dur = formatDuration(state.alert.elapsedSeconds);
      $("#global-alert-timer").textContent = dur;
      $("#alert-duration-text").textContent =
        state.alert.stage === 1 ? `預警確認中 (${dur})` : `正式警報中 (${dur})`;
    }, 1000);
  }

  function triggerStage1Misclick() {
    const now = new Date();
    state.alert.stage = 1;
    state.alert.triggeredAt = now;
    state.alert.elapsedSeconds = 0;
    startAlertTimer();

    state.alert.logs.unshift({
      id: Date.now(),
      type: "warn",
      title: "⚠️ 一段誤觸警報（疑似誤觸）",
      time: formatTimeHMS(now),
      detail: `位置：${state.location.address}｜等待家長確認是否誤觸`
    });

    state.history.unshift({
      id: Date.now() + 1,
      time: formatTimeHM(now),
      title: "⚠️ 一段誤觸警報（待確認）",
      address: state.location.address,
      type: "alert",
      statusLabel: "疑似誤觸",
      waypointIndex: state.waypointIndex
    });

    addNotification("一段誤觸警報", "偵測到別針短按，請確認是否為誤觸。", "warn");
    renderAll();
    showToast("⚠️ 偵測到一段誤觸警報", "請確認孩子是否不慎誤觸別針，或升級為正式警報。", "warn");
  }

  function triggerStage2Formal() {
    const now = new Date();
    const wasStage1 = state.alert.stage === 1;
    state.alert.stage = 2;
    if (!wasStage1) {
      state.alert.triggeredAt = now;
      state.alert.elapsedSeconds = 0;
      startAlertTimer();
    }

    state.alert.logs.unshift({
      id: Date.now(),
      type: "danger",
      title: "🚨 二段式正式警報觸發",
      time: formatTimeHMS(now),
      detail: `緊急位置：${state.location.address}｜建議立即確認或撥打 110`
    });

    state.history.unshift({
      id: Date.now() + 1,
      time: formatTimeHM(now),
      title: "🚨 二段式正式警報觸發",
      address: state.location.address,
      type: "alert",
      statusLabel: "正式警報",
      waypointIndex: state.waypointIndex
    });

    addNotification("🚨 二段式正式警報！", `位置：${state.location.name}，請立即處理！`, "danger");
    renderAll();
    showToast("🚨 二段式正式警報觸發！", "已啟動高優先級紅色警戒介面，請立即確認孩子安全。", "danger");
    openStage2Emergency110Modal();
  }

  function resolveAlert() {
    if (state.alert.stage === 0) return;

    const now = new Date();
    const prevStage = state.alert.stage;
    const dur = formatDuration(state.alert.elapsedSeconds);
    if (state.alert.timerId) {
      clearInterval(state.alert.timerId);
      state.alert.timerId = null;
    }

    state.alert.stage = 0;
    state.alert.logs.unshift({
      id: Date.now(),
      type: "resolved",
      title: prevStage === 1 ? "已確認為誤觸並解除" : "正式警報已解除（確認安全）",
      time: formatTimeHMS(now),
      detail: `持續時間 ${dur} · 系統恢復正常監控`
    });

    state.history.unshift({
      id: Date.now() + 1,
      time: formatTimeHM(now),
      title: prevStage === 1 ? "✅ 誤觸警報已解除" : "✅ 正式警報已解除",
      address: state.location.address,
      type: "safe",
      statusLabel: "已恢復安全",
      waypointIndex: state.waypointIndex
    });

    addNotification("警報已解除", "系統已恢復正常安全監控。", "safe");
    renderAll();
    showToast("警報已解除", "介面已恢復為正常安全狀態。", "success");
  }

  // ==================== BATTERY SIMULATION ====================
  function setBatteryLevel(val, silent = false) {
    const prevLow = state.device.battery <= 20;
    const clamped = Math.max(5, Math.min(100, Number(val)));
    state.device.battery = clamped;

    if (clamped <= 20 && !prevLow && !silent) {
      addNotification("別針低電量警示", `GuardKid Pin S2 電量僅剩 ${clamped}%，請提醒充電。`, "warn");
      showToast("⚠️ 別針低電量警示", `電量僅剩 ${clamped}%，請盡快充電。`, "warn");
    }

    renderAll();
  }

  // ==================== RENDERING ====================
  function renderAll() {
    renderGlobalStatus();
    renderHome();
    renderAlertPage();
    renderHistory();
    renderDevicePage();
    renderContactsPage();
    updateGoogleMapDisplay();
  }

  function renderGlobalStatus() {
    const stage = state.alert.stage;
    const bat = state.device.battery;
    const isLowBat = bat <= 20;

    const banner = $("#global-alert-banner");
    banner.classList.toggle("hidden", stage === 0);
    banner.classList.toggle("stage1", stage === 1);

    if (stage === 1) {
      $("#global-alert-tag").textContent = "一段誤觸預警";
      $("#global-alert-text").textContent = `林小安：疑似誤觸別針按鈕｜${state.location.name}`;
      $("#global-alert-timer").textContent = formatDuration(state.alert.elapsedSeconds);
    } else if (stage === 2) {
      $("#global-alert-tag").textContent = "二段式正式警報";
      $("#global-alert-text").textContent = `林小安觸發正式緊急警報｜${state.location.name}`;
      $("#global-alert-timer").textContent = formatDuration(state.alert.elapsedSeconds);
    }

    $("#low-battery-banner").classList.toggle("hidden", !isLowBat);
    $("#low-battery-percent").textContent = `${bat}%`;

    const sDot = $("#sidebar-status-dot");
    const sState = $("#sidebar-child-state");
    sDot.className = `status-dot ${stage === 2 ? "danger" : stage === 1 ? "warn" : "safe"}`;
    sState.className = `sidebar-child-state ${stage === 2 ? "danger" : stage === 1 ? "warn" : ""}`;
    sState.textContent =
      stage === 2 ? "🚨 正式警報中" : stage === 1 ? "⚠️ 誤觸確認中" : state.location.statusText;

    $("#sidebar-alert-badge").classList.toggle("hidden", stage === 0);
    $("#bottom-alert-badge").classList.toggle("hidden", stage === 0);
    $("#sidebar-battery-badge").classList.toggle("hidden", !isLowBat);
    $("#bottom-battery-dot").classList.toggle("hidden", !isLowBat);

    const batChip = $("#topbar-battery-chip");
    batChip.classList.toggle("low-bat", isLowBat);
    $("#topbar-battery-text").textContent = `${bat}%`;

    const connChip = $("#topbar-conn-chip");
    connChip.classList.toggle("online", state.device.online);
    connChip.classList.toggle("offline", !state.device.online);
    $("#topbar-conn-text").textContent = state.device.online ? "4G 已連線" : "已離線";
  }

  function renderHome() {
    const stage = state.alert.stage;
    const loc = state.location;
    const heroCard = $("#home-child-card");
    const avatarBadge = $("#home-avatar-badge");
    const pill = $("#home-status-pill");

    heroCard.classList.toggle("alert-state", stage === 2);
    heroCard.classList.toggle("warn-state", stage === 1);

    if (stage === 2) {
      avatarBadge.className = "avatar-status-badge danger";
      avatarBadge.textContent = "警報";
      pill.className = "status-pill danger";
      $("#home-status-text").textContent = "正式警報中";
    } else if (stage === 1) {
      avatarBadge.className = "avatar-status-badge warn";
      avatarBadge.textContent = "預警";
      pill.className = "status-pill warn";
      $("#home-status-text").textContent = "一段誤觸確認中";
    } else if (!state.device.online) {
      avatarBadge.className = "avatar-status-badge warn";
      avatarBadge.textContent = "離線";
      pill.className = "status-pill warn";
      $("#home-status-text").textContent = "等待別針連線";
    } else {
      const modeClass =
        !loc.inSafeZone ? "warn" : loc.statusType === "moving" ? "moving" : "safe";
      avatarBadge.className = `avatar-status-badge ${modeClass}`;
      avatarBadge.textContent = !loc.inSafeZone ? "超界" : loc.statusType === "moving" ? "移動" : "安全";
      pill.className = `status-pill ${modeClass}`;
      $("#home-status-text").textContent = loc.statusText;
    }

    const nearest = getNearestFrequentInfo(loc.lat, loc.lng);
    const outOfZone = nearest.distanceKm > state.safeZoneRadiusKm;
    $("#home-radius-label").textContent = formatRadiusLabel(state.safeZoneRadiusKm);
    const distBadge = $("#home-distance-badge");
    distBadge.textContent = outOfZone
      ? `超出範圍 (${nearest.distanceKm.toFixed(2)} km)`
      : `距${nearest.name} ${nearest.distanceKm.toFixed(2)} km`;
    distBadge.classList.toggle("out-zone", outOfZone);

    $("#sim-offset-km-label").textContent = `${state.simOffsetKm.toFixed(1)} km`;
    $("#sim-distance-slider").value = state.simOffsetKm;
    $$(".freq-place-btn").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.freqIdx) === state.frequentBaseIndex);
    });

    $("#home-location-address").textContent = loc.address;
    $("#home-last-update").textContent = formatTimeHMS(loc.lastUpdated);
    $("#home-conn-status").textContent = state.device.online ? loc.method : "暫時離線";
    $("#home-battery-value").textContent = `${state.device.battery}%`;
  }

  function renderAlertPage() {
    const stage = state.alert.stage;
    const hero = $("#alert-hero-card");
    const beacon = $("#alert-beacon");
    const badge = $("#alert-state-badge");

    hero.classList.remove("normal", "stage1-warn", "active-danger");
    beacon.classList.remove("normal", "warn", "danger");
    badge.classList.remove("normal", "warn", "danger");

    if (stage === 0) {
      hero.classList.add("normal");
      beacon.classList.add("normal");
      badge.classList.add("normal");
      badge.textContent = "系統正常監控中";
      $("#alert-main-heading").textContent = "目前無緊急警報";
      $("#alert-main-desc").textContent =
        "系統採用「二段式警報機制」避免孩子誤觸造成恐慌：一段為誤觸預警確認，二段為正式緊急警報觸發。";
      $("#alert-beacon-inner").setAttribute("d", "M9 12l2 2 4-4");

      $("#alert-active-telemetry").classList.add("hidden");
      $("#btn-trigger-stage1").classList.remove("hidden");
      $("#btn-trigger-stage2").classList.remove("hidden");
      $("#btn-escalate-stage2").classList.add("hidden");
      $("#btn-resolve-alert").classList.add("hidden");
    } else if (stage === 1) {
      hero.classList.add("stage1-warn");
      beacon.classList.add("warn");
      badge.classList.add("warn");
      badge.textContent = "⚠️ 一段誤觸預警";
      $("#alert-main-heading").textContent = "偵測到一段誤觸警報，請確認狀況";
      $("#alert-main-desc").textContent =
        "別針按鈕被短按觸發一級警示。若為孩子不小心誤觸，可直接解除；若確認有危險，請立即升級為二段式正式警報。";
      $("#alert-beacon-inner").setAttribute("d", "M12 8v4m0 4h.01");

      $("#alert-active-telemetry").classList.remove("hidden");
      $("#alert-trigger-time").textContent = formatTimeHMS(state.alert.triggeredAt);
      $("#alert-duration-text").textContent = `預警確認中 (${formatDuration(state.alert.elapsedSeconds)})`;
      $("#alert-location-text").textContent = state.location.name;
      $("#alert-reason-text").textContent = "第一段：疑似誤觸";

      $("#btn-trigger-stage1").classList.add("hidden");
      $("#btn-trigger-stage2").classList.add("hidden");
      $("#btn-escalate-stage2").classList.remove("hidden");
      $("#btn-resolve-alert").classList.remove("hidden");
    } else {
      hero.classList.add("active-danger");
      beacon.classList.add("danger");
      badge.classList.add("danger");
      badge.textContent = "🚨 二段式正式警報中";
      $("#alert-main-heading").textContent = "正式緊急警報觸發！請立即確認孩子安全";
      $("#alert-main-desc").textContent =
        "系統已進入最高警戒模式並持續更新 Google 地圖座標。如有需要請立即前往「110 求助」使用報案資訊。";
      $("#alert-beacon-inner").setAttribute("d", "M12 8v4m0 4h.01");

      $("#alert-active-telemetry").classList.remove("hidden");
      $("#alert-trigger-time").textContent = formatTimeHMS(state.alert.triggeredAt);
      $("#alert-duration-text").textContent = `正式警報中 (${formatDuration(state.alert.elapsedSeconds)})`;
      $("#alert-location-text").textContent = state.location.name;
      $("#alert-reason-text").textContent = "第二段：正式緊急警報";

      $("#btn-trigger-stage1").classList.add("hidden");
      $("#btn-trigger-stage2").classList.add("hidden");
      $("#btn-escalate-stage2").classList.add("hidden");
      $("#btn-resolve-alert").classList.remove("hidden");
    }

    $("#alert-log-count").textContent = `${state.alert.logs.length} 筆`;
    const radiusLabel = formatRadiusLabel(state.safeZoneRadiusKm);
    $("#safe-radius-badge").textContent = `半徑 ${radiusLabel}`;
    $("#guide-radius-text").textContent = radiusLabel;
    $$(".radius-chip").forEach((chip) => {
      chip.classList.toggle("active", Number(chip.dataset.radius) === state.safeZoneRadiusKm);
    });
    $("#toggle-notify-only").checked = state.notifyOnlyMode;
    $("#alert-history-list").innerHTML = state.alert.logs
      .map(
        (log) => `
        <li class="alert-log-item ${log.type}">
          <div class="alert-log-top">
            <span>${log.title}</span>
            <span>${log.time}</span>
          </div>
          <div class="alert-log-meta">${log.detail}</div>
        </li>
      `
      )
      .join("");
  }

  function renderHistory() {
    const container = $("#timeline-container");
    const items = state.history.filter((item) =>
      state.historyFilter === "all" ? true : item.type === state.historyFilter
    );

    if (items.length === 0) {
      container.innerHTML = `<p class="card-subtitle">此分類目前尚無紀錄。</p>`;
      return;
    }

    container.innerHTML = items
      .map((item) => {
        const pillClass =
          item.type === "alert" ? "danger" : item.type === "moving" ? "moving" : "safe";
        return `
          <div class="timeline-item type-${item.type}">
            <div>
              <div class="timeline-time">${item.time}</div>
              <div class="timeline-title">${item.title}</div>
              <div class="timeline-address">${item.address}</div>
            </div>
            <span class="status-pill ${pillClass}">${item.statusLabel}</span>
          </div>
        `;
      })
      .join("");
  }

  function renderDevicePage() {
    const bat = state.device.battery;
    const isLow = bat <= 20;

    $("#device-battery-percent").textContent = `${bat}%`;
    $("#slider-battery-label").textContent = `${bat}%`;
    $("#battery-sim-slider").value = bat;

    const circumference = 364.42;
    const ring = $("#device-battery-ring");
    ring.style.strokeDashoffset = (circumference - (bat / 100) * circumference).toFixed(1);
    ring.style.stroke = isLow ? "#dc2626" : bat <= 40 ? "#d97706" : "#16a34a";

    $("#device-battery-subtext").textContent = isLow ? "⚠️ 低電量" : "正常供電";

    const pill = $("#device-battery-status-pill");
    pill.className = `status-pill ${isLow ? "danger" : "safe"}`;
    pill.textContent = isLow ? "低電量警示" : "電量正常";

    $("#device-low-bat-alert-box").classList.toggle("hidden", !isLow);
    $("#device-conn-spec").textContent = state.device.online
      ? "4G LTE + GPS 正常連線"
      : "連線中斷（等待重新連線）";
    $("#device-pin-lock").textContent = state.device.online
      ? "已扣緊（無異常拆卸）"
      : "最後回報：已扣緊";
    $("#device-radius-spec").textContent = `${formatRadiusLabel(state.safeZoneRadiusKm)}（防室內訊號漂移）`;
  }

  function renderContactsPage() {
    // Child safety info card is static/synced via copy button
  }

  // ==================== MODALS (110 DIAL & NOTIFICATIONS) ====================
  function openModal(title, bodyHtml) {
    $("#modal-title").textContent = title;
    $("#modal-body").innerHTML = bodyHtml;
    $("#app-modal-backdrop").classList.remove("hidden");
  }

  function closeModal() {
    if (callTimerId) {
      clearInterval(callTimerId);
      callTimerId = null;
    }
    $("#app-modal-backdrop").classList.add("hidden");
  }

  function openStage2Emergency110Modal() {
    const latStr = state.location.lat.toFixed(4);
    const lngStr = state.location.lng.toFixed(4);
    openModal(
      "🚨 確認正式警報｜110 緊急報案",
      `
        <div class="call-sim-box">
          <div class="call-sim-avatar">110</div>
          <h3 style="margin:0 0 6px;color:#991b1b;">二段式正式警報已確認！</h3>
          <p style="margin:0 0 12px;font-size:0.86rem;color:#475569;">
            若確認孩童發生危險或失聯，請立即撥打 <strong>110</strong> 報案並提供下方定位座標。
          </p>
          <div style="font-size:0.82rem;color:#0f294a;background:#fef2f2;border:1px solid #fecaca;padding:11px;border-radius:12px;margin-bottom:16px;text-align:left;">
            <div><strong>孩童姓名：</strong>林小安（8 歲）</div>
            <div><strong>目前座標：</strong>${latStr}, ${lngStr}</div>
            <div><strong>位置地址：</strong>${state.location.address}</div>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button type="button" id="btn-modal-dial-110" class="btn btn-danger-solid" style="width:100%;">
              立即模擬撥打 110 報案
            </button>
            <button type="button" id="btn-modal-copy-110" class="btn btn-secondary" style="width:100%;">
              複製報案座標與位置
            </button>
            <button type="button" id="btn-modal-dismiss-110" class="btn" style="width:100%;background:#f8fafc;color:#475569;border:1px solid #e2e8f0;">
              稍後處理（留在此頁）
            </button>
          </div>
        </div>
      `
    );

    $("#btn-modal-dial-110").addEventListener("click", open110CallModal);
    $("#btn-modal-copy-110").addEventListener("click", () => {
      copyText(`${latStr}, ${lngStr}（${state.location.address}）`, "已複製報案座標與地址。");
    });
    $("#btn-modal-dismiss-110").addEventListener("click", closeModal);
  }

  function open110CallModal() {
    let seconds = 0;
    openModal(
      "110 報案撥號模擬",
      `
        <div class="call-sim-box">
          <div class="call-sim-avatar">110</div>
          <h3 style="margin:0 0 4px;color:#0f294a;">110 警察局報案專線</h3>
          <p style="margin:0;color:#64748b;">緊急協尋報案模擬</p>
          <div id="call-sim-timer" class="call-sim-status">正在接通 110 勤務中心...</div>
          <p style="font-size:0.82rem;color:#475569;background:#fef2f2;padding:10px;border-radius:12px;margin-bottom:16px;">
            已備妥座標：<strong>${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}</strong><br/>
            ${state.location.address}
          </p>
          <button type="button" id="btn-end-110-call" class="btn btn-danger-solid" style="width:100%;">結束通話</button>
        </div>
      `
    );

    setTimeout(() => {
      const el = $("#call-sim-timer");
      if (!el) return;
      el.textContent = "通話中 · 00:00";
      callTimerId = setInterval(() => {
        seconds += 1;
        const t = $("#call-sim-timer");
        if (t) t.textContent = `通話中 · ${formatDuration(seconds)}`;
      }, 1000);
    }, 750);

    $("#btn-end-110-call").addEventListener("click", () => {
      closeModal();
      showToast("已結束 110 模擬撥號", "可隨時再次查看或複製座標資訊。", "info");
    });
  }

  function openNotificationCenter() {
    $("#notify-dot").classList.add("hidden");
    const itemsHtml = state.notifications
      .map(
        (n) => `
        <li class="alert-log-item ${n.level === "danger" ? "danger" : n.level === "warn" ? "warn" : n.level === "safe" ? "resolved" : ""}">
          <div class="alert-log-top">
            <span>${n.title}</span>
            <span>${n.time}</span>
          </div>
          <div class="alert-log-meta">${n.desc}</div>
        </li>
      `
      )
      .join("");

    openModal("家長端通知中心", `<ul class="alert-log-list" style="max-height:340px;overflow-y:auto;">${itemsHtml}</ul>`);
  }

  // ==================== EVENT BINDING ====================
  function bindEvents() {
    document.addEventListener("click", (e) => {
      const pageBtn = e.target.closest("[data-page]");
      if (pageBtn) {
        navigateTo(pageBtn.dataset.page);
        return;
      }

      const gotoBtn = e.target.closest("[data-goto]");
      if (gotoBtn) {
        navigateTo(gotoBtn.dataset.goto);
      }
    });

    // Home
    $("#btn-refresh-location").addEventListener("click", refreshLocationPing);
    $("#btn-sim-move").addEventListener("click", () => {
      const nextIdx = (state.waypointIndex + 1) % WAYPOINTS.length;
      setChildWaypoint(nextIdx, true);
      showToast("已更新模擬位置", `移動至：${WAYPOINTS[nextIdx].name}`, "info");
    });
    $("#btn-center-map").addEventListener("click", () => {
      updateGoogleMapDisplay();
      showToast("地圖已置中", `已鎖定座標 ${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}`, "info");
    });
    $("#btn-toggle-map-mode").addEventListener("click", () => {
      state.mapMode = state.mapMode === "embed" ? "sim" : "embed";
      updateGoogleMapDisplay();
    });
    $("#btn-home-center-sos").addEventListener("click", () => navigateTo("alert"));

    // Frequent places & simulated distance offset
    $$(".freq-place-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.freqIdx);
        applySimulatedOffset(0, idx);
        showToast("已切換常去地點", `模擬位置設於「${WAYPOINTS[idx].name}」。`, "info");
      });
    });

    $("#sim-distance-slider").addEventListener("input", (e) => {
      applySimulatedOffset(e.target.value, state.frequentBaseIndex);
    });

    $$(".btn-preset[data-offset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applySimulatedOffset(btn.dataset.offset, state.frequentBaseIndex);
      });
    });

    // Topbar & Banner
    $("#banner-resolve-btn").addEventListener("click", resolveAlert);
    $("#topbar-battery-chip").addEventListener("click", () => navigateTo("device"));
    $("#topbar-conn-chip").addEventListener("click", () => navigateTo("device"));
    $("#topbar-notify-btn").addEventListener("click", openNotificationCenter);

    // Two-stage Alert
    $("#btn-trigger-stage1").addEventListener("click", triggerStage1Misclick);
    $("#btn-trigger-stage2").addEventListener("click", triggerStage2Formal);
    $("#btn-escalate-stage2").addEventListener("click", triggerStage2Formal);
    $("#btn-resolve-alert").addEventListener("click", resolveAlert);

    $$(".radius-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.safeZoneRadiusKm = Number(chip.dataset.radius);
        evaluateZoneAndNotify("radius_change");
        renderAll();
        const label = formatRadiusLabel(state.safeZoneRadiusKm);
        showToast(
          "安全區域半徑已更新",
          `已調整為 ${label}${state.safeZoneRadiusKm >= 1 ? "，可有效減少室內訊號漂移誤報。" : "。"}`,
          "success"
        );
      });
    });

    $("#toggle-notify-only").addEventListener("change", (e) => {
      state.notifyOnlyMode = e.target.checked;
      showToast(
        "通知模式設定",
        e.target.checked ? "已設定為僅接收通知提醒（不需 SOS 按鍵）。" : "已關閉純通知提醒模式。",
        "info"
      );
    });

    // History
    $$(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        $$(".filter-chip").forEach((c) => c.classList.remove("active"));
        chip.classList.add("active");
        state.historyFilter = chip.dataset.filter;
        renderHistory();
      });
    });
    $("#btn-add-sim-history").addEventListener("click", () => {
      const nextIdx = (state.waypointIndex + 1) % WAYPOINTS.length;
      setChildWaypoint(nextIdx, true);
      showToast("已新增定位紀錄", `時間軸加入「${WAYPOINTS[nextIdx].name}」`, "success");
    });

    // Device (Pin)
    $("#battery-sim-slider").addEventListener("input", (e) => setBatteryLevel(e.target.value));
    $$(".btn-preset[data-bat]").forEach((btn) => {
      btn.addEventListener("click", () => setBatteryLevel(btn.dataset.bat));
    });
    $("#btn-toggle-offline").addEventListener("click", () => {
      state.device.online = !state.device.online;
      renderAll();
      showToast(
        state.device.online ? "別針已恢復連線" : "已模擬別針離線",
        state.device.online ? "4G 與 GPS 定位同步恢復。" : "目前保留最後已知位置。",
        state.device.online ? "success" : "warn"
      );
    });

    // 110 & Safety Card
    $("#btn-dial-110").addEventListener("click", open110CallModal);
    $("#btn-copy-safety-card").addEventListener("click", () => {
      const cardText = [
        "【兒童安全協尋資訊卡】",
        "姓名：林小安（男 / 8歲）",
        "學校：台北市大安國民小學 二年甲班",
        "血型：O型｜身高體重：128cm / 26kg",
        "別針配戴：亮黃色書包肩帶配戴深藍色 GuardKid Pin S2 定位別針",
        `最後定位：${state.location.address} (${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)})`
      ].join("\n");
      copyText(cardText, "已複製完整兒童安全資訊卡。");
    });

    // Modal close
    $("#modal-close-btn").addEventListener("click", closeModal);
    $("#app-modal-backdrop").addEventListener("click", (e) => {
      if (e.target === $("#app-modal-backdrop")) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("#app-modal-backdrop").classList.contains("hidden")) closeModal();
    });
  }

  function init() {
    const avatarHtml = createChildAvatarSVG();
    $("#sidebar-avatar").innerHTML = avatarHtml;
    $("#home-child-avatar").innerHTML = avatarHtml;
    $("#contacts-child-avatar").innerHTML = avatarHtml;

    bindEvents();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
