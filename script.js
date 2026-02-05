const state = {
  noMoves: 0,
  noEnabled: true,
  floatersTimer: null,
  yesScale: 1,
  lastTrailAt: 0,
};

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function safeAreaRect(el) {
  const r = el.getBoundingClientRect();
  // Keep some padding from edges so it never gets clipped.
  const pad = 14;
  return {
    left: r.left + pad,
    top: r.top + pad,
    right: r.right - pad,
    bottom: r.bottom - pad,
    width: Math.max(0, r.width - pad * 2),
    height: Math.max(0, r.height - pad * 2),
  };
}

let confettiInstance = null;
function setupConfetti() {
  const canvas = document.getElementById("confettiCanvas");
  if (!canvas) return;
  if (typeof confetti === "undefined") return;

  const resize = () => {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = "100vw";
    canvas.style.height = "100vh";
  };

  resize();
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("orientationchange", () => setTimeout(resize, 150), { passive: true });

  confettiInstance = confetti.create(canvas, { resize: false, useWorker: true });
}

function fireConfetti() {
  if (!confettiInstance) {
    spawnBurst(28);
    return;
  }

  const end = Date.now() + 1500;
  (function frame() {
    confettiInstance({
      particleCount: 12,
      spread: 90,
      startVelocity: 45,
      ticks: 190,
      origin: { x: Math.random(), y: Math.random() * 0.35 },
    });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();

  setTimeout(() => {
    confettiInstance({
      particleCount: 280,
      spread: 140,
      startVelocity: 60,
      ticks: 220,
      origin: { x: 0.5, y: 0.6 },
    });
  }, 280);
}

function moveNoButtonAway({ clientX, clientY }, noBtn, noZone, actions) {
  if (!state.noEnabled) return;

  const zoneRect = safeAreaRect(noZone);
  const btnRect = noBtn.getBoundingClientRect();
  const btnW = btnRect.width;
  const btnH = btnRect.height;

  // If the zone is too small (rare on tiny screens), don't teleport.
  if (zoneRect.width < btnW + 8 || zoneRect.height < btnH + 8) return;

  const zoneClientRect = noZone.getBoundingClientRect();
  const currentLocalX = btnRect.left - zoneClientRect.left;
  const currentLocalY = btnRect.top - zoneClientRect.top;

  // Directional push away from pointer (feels “alive” like the example you shared).
  let dx = (btnRect.left + btnW / 2) - clientX;
  let dy = (btnRect.top + btnH / 2) - clientY;
  let mag = Math.hypot(dx, dy) || 1;
  dx /= mag;
  dy /= mag;

  const step = 160 + Math.min(140, state.noMoves * 10);
  let localX = currentLocalX + dx * step;
  let localY = currentLocalY + dy * step;

  // Clamp within the zone.
  localX = clamp(localX, 0, zoneClientRect.width - btnW);
  localY = clamp(localY, 0, zoneClientRect.height - btnH);

  // If clamped too hard (corner-stuck), fall back to “teleport far away”.
  const cornerStuck = Math.abs(localX - currentLocalX) < 6 && Math.abs(localY - currentLocalY) < 6;
  if (cornerStuck) {
    const tries = 12;
    let best = null;
    for (let i = 0; i < tries; i++) {
      const x = rand(zoneRect.left, zoneRect.right - btnW);
      const y = rand(zoneRect.top, zoneRect.bottom - btnH);
      const cx = x + btnW / 2;
      const cy = y + btnH / 2;
      const ddx = cx - clientX;
      const ddy = cy - clientY;
      const dist2 = ddx * ddx + ddy * ddy;
      const jitter = rand(0, 5000);
      const score = dist2 + jitter;
      if (!best || score > best.score) best = { x, y, score };
    }
    if (!best) return;
    localX = best.x - zoneClientRect.left;
    localY = best.y - zoneClientRect.top;
    localX = clamp(localX, 0, zoneClientRect.width - btnW);
    localY = clamp(localY, 0, zoneClientRect.height - btnH);
  }

  // Ensure button never overlaps "Yes" button too closely (avoid accidental misclicks).
  const yesBtn = document.getElementById("yesBtn");
  const yesRect = yesBtn.getBoundingClientRect();
  const proposedViewportLeft = zoneClientRect.left + localX;
  const proposedViewportTop = zoneClientRect.top + localY;
  const proposed = {
    left: proposedViewportLeft,
    right: proposedViewportLeft + btnW,
    top: proposedViewportTop,
    bottom: proposedViewportTop + btnH,
  };
  const overlapsYes =
    proposed.left < yesRect.right + 8 &&
    proposed.right > yesRect.left - 8 &&
    proposed.top < yesRect.bottom + 8 &&
    proposed.bottom > yesRect.top - 8;

  if (overlapsYes) {
    // If too close, nudge away horizontally inside the zone.
    const push = proposed.left < yesRect.left ? -1 : 1;
    const nudgedX = clamp(localX + push * 60, 0, zoneClientRect.width - btnW);
    noBtn.style.left = `${nudgedX}px`;
    noBtn.style.top = `${localY}px`;
  } else {
    noBtn.style.left = `${localX}px`;
    noBtn.style.top = `${localY}px`;
  }

  noBtn.style.position = "absolute";
  state.noMoves += 1;

  // Make "Yes" grow a bit each time "No" escapes (cute + effective).
  state.yesScale = Math.min(1.9, state.yesScale + 0.06);
  yesBtn.style.setProperty("--scale", String(state.yesScale));

  // After enough dodges, make it even “shyer”.
  if (state.noMoves >= 8) {
    noBtn.textContent = pick(["No 😼", "No 🙃", "No 🏃‍♂️", "No 🙈"]);
  }
}

function setupNoButton() {
  const noBtn = document.getElementById("noBtn");
  const noZone = document.getElementById("noZone");
  const actions = document.getElementById("actions");

  // Initialize within zone.
  noBtn.style.position = "absolute";
  noBtn.style.left = "18px";
  noBtn.style.top = "0px";

  // Desktop: flee when pointer gets close.
  const proximityHandler = (e) => {
    const btnRect = noBtn.getBoundingClientRect();
    const cx = btnRect.left + btnRect.width / 2;
    const cy = btnRect.top + btnRect.height / 2;
    const dx = cx - e.clientX;
    const dy = cy - e.clientY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // The “fear radius”.
    const fear = 120;
    if (dist < fear) moveNoButtonAway(e, noBtn, noZone, actions);
  };

  window.addEventListener("mousemove", proximityHandler, { passive: true });

  // Mobile: move away on touch start, so it can’t really be tapped.
  noBtn.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches && e.touches[0];
      if (!t) return;
      moveNoButtonAway(t, noBtn, noZone, actions);
    },
    { passive: true }
  );

  // In case someone keyboard-focuses it (accessibility), keep it stable so it’s not frustrating.
  noBtn.addEventListener("focus", () => {
    state.noEnabled = false;
    noBtn.textContent = "No (ok you got me) 😳";
  });
  noBtn.addEventListener("blur", () => {
    state.noEnabled = true;
  });

  // If they somehow click it, be playful.
  noBtn.addEventListener("click", (e) => {
    state.noEnabled = false;
    noBtn.textContent = "WAIT— 😱";
    spawnBurst(10);
    setTimeout(() => {
      state.noEnabled = true;
      noBtn.textContent = "No 🙈";
      moveNoButtonAway(e, noBtn, noZone, actions);
    }, 300);
  });

  // Keep it inside when resizing.
  window.addEventListener(
    "resize",
    () => {
      // Reset to a sane position so it doesn't end up outside after resize.
      noBtn.style.left = "18px";
      noBtn.style.top = "0px";
    },
    { passive: true }
  );
}

function spawnFloater(emoji) {
  const floaters = document.getElementById("floaters");
  const el = document.createElement("div");
  el.className = "floater";
  el.textContent = emoji;

  const left = rand(4, 96);
  const dur = rand(4.2, 7.8);
  const dx = rand(-80, 80);
  const rot = rand(-22, 22);
  const size = rand(16, 26);

  el.style.left = `${left}vw`;
  el.style.animationDuration = `${dur}s`;
  el.style.setProperty("--dx", `${dx}px`);
  el.style.setProperty("--rot", `${rot}deg`);
  el.style.fontSize = `${size}px`;

  floaters.appendChild(el);
  setTimeout(() => el.remove(), (dur + 0.3) * 1000);
}

function startFloaters() {
  const emojis = ["💖", "💛", "💘", "🐾", "✨", "😺", "🌆", "🍌", "🦊", "🐰"];
  const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  // gentle ambient floaters
  state.floatersTimer = setInterval(() => {
    spawnFloater(pick(emojis));
  }, 620);
}

function stopFloaters() {
  if (state.floatersTimer) clearInterval(state.floatersTimer);
  state.floatersTimer = null;
}

function spawnBurst(count = 18) {
  const emojis = ["💖", "💛", "💘", "✨", "🐾", "😺", "🍌", "🦊", "🐰"];
  for (let i = 0; i < count; i++) {
    setTimeout(() => spawnFloater(pick(emojis)), i * 40);
  }
}

function setupPawTrail() {
  const prefersReduced =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) return;

  window.addEventListener(
    "pointermove",
    (e) => {
      const now = performance.now();
      if (now - state.lastTrailAt < 85) return; // throttle
      state.lastTrailAt = now;

      const el = document.createElement("div");
      el.className = "trail";
      el.textContent = pick(["🐾", "💛", "✨"]);
      const x = Math.round(e.clientX + rand(-10, 10));
      const y = Math.round(e.clientY + rand(-10, 10));
      const r = `${Math.round(rand(-18, 18))}deg`;
      el.style.setProperty("--x", `${x}px`);
      el.style.setProperty("--y", `${y}px`);
      el.style.setProperty("--r", r);
      el.style.fontSize = `${Math.round(rand(14, 18))}px`;
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 980);
    },
    { passive: true }
  );
}

function buildMessage(name) {
  const who = name && name.trim().length ? name.trim() : "Polina";
  return `Valentine’s Day proposal update:\n\n✅ ${who} said YES 💖\n\nSo… it’s official: you + me.\nMinion giggles, Zootopia vibes, and cats supervising 🐾😺\n\n(Also: I’m smiling like an idiot right now.)`;
}

function setupYesFlow() {
  const yesBtn = document.getElementById("yesBtn");
  const wrap = document.getElementById("wrap");
  const card = wrap.querySelector(".card");
  const success = document.getElementById("success");
  const restartBtn = document.getElementById("restartBtn");
  const nameInput = document.getElementById("nameInput");
  const copyBtn = document.getElementById("copyBtn");
  const copyHint = document.getElementById("copyHint");

  const showSuccess = () => {
    // Hide the question card, show success card
    card.classList.add("hidden");
    success.classList.remove("hidden");
    fireConfetti();
    spawnBurst(18);
  };

  yesBtn.addEventListener("click", () => {
    showSuccess();
  });

  restartBtn.addEventListener("click", () => {
    success.classList.add("hidden");
    card.classList.remove("hidden");
    nameInput.value = "";
    copyHint.textContent = "Copy a cute message to send her (WhatsApp/IG/etc).";
    state.noMoves = 0;
    state.yesScale = 1;
    yesBtn.style.setProperty("--scale", "1");
    spawnBurst(12);
  });

  copyBtn.addEventListener("click", async () => {
    const msg = buildMessage(nameInput.value);
    try {
      await navigator.clipboard.writeText(msg);
      copyHint.textContent = "Copied! Paste it into your chat app 💌";
      spawnBurst(10);
    } catch {
      // Fallback: prompt
      const ok = window.prompt("Copy this message:", msg);
      if (ok !== null) copyHint.textContent = "Nice. Send it! 💌";
    }
  });
}

function init() {
  setupConfetti();
  setupNoButton();
  setupYesFlow();
  setupPawTrail();
  startFloaters();
  // A tiny burst on load.
  setTimeout(() => spawnBurst(10), 400);
}

document.addEventListener("DOMContentLoaded", init);

