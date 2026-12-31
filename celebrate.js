// Confetti and fireworks. The canvas only exists while something is moving.

const COLOURS = ['#dba514', '#f0cf6e', '#d9893f', '#a8772f', '#ffffff'];
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (min, max) => min + Math.random() * (max - min);

let stopCurrent = () => {};

// kind: "line" is one shower of confetti, "bingo" adds fireworks for several seconds.
export function celebrate(kind, parent) {
  stopCurrent();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'celebration';
  canvas.setAttribute('aria-hidden', 'true');
  const scale = Math.min(devicePixelRatio || 1, 2);
  const width = innerWidth;
  const height = innerHeight;
  canvas.width = width * scale;
  canvas.height = height * scale;
  parent.prepend(canvas);
  const pen = canvas.getContext('2d');
  pen.scale(scale, scale);
  pen.lineCap = 'round';

  let papers = [];
  let sparks = [];
  let shells = kind === 'bingo' ? 11 : 0;
  let nextShell = 0;
  let time = 0;
  let last = performance.now();
  let frame = requestAnimationFrame(draw);

  const amount = Math.min(150, 70 + width / 8);
  for (const side of [0, 1]) {
    for (let i = 0; i < amount / 2; i++) {
      papers.push({
        x: side * width,
        y: height * 0.75,
        vx: (side ? -1 : 1) * between(0.1, 1) * Math.min(width, 700),
        vy: -between(0.7, 1.5) * height,
        size: between(6, 11),
        turn: between(0, 6),
        speed: between(4, 11),
        colour: pick(COLOURS),
      });
    }
  }

  function explode() {
    const x = between(0.15, 0.85) * width;
    const y = between(0.1, 0.5) * height;
    const colour = pick(COLOURS);
    const reach = between(150, 260);
    for (let i = 0; i < 56; i++) {
      const angle = (i / 56) * Math.PI * 2;
      const speed = reach * (i % 2 ? between(0.85, 1) : between(0.35, 0.6));
      const life = between(1, 1.6);
      sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life, full: life, colour });
    }
  }

  function draw(now) {
    const step = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += step;
    pen.clearRect(0, 0, width, height);

    if (shells > 0 && time >= nextShell) {
      explode();
      shells--;
      nextShell = time + between(0.35, 0.8);
    }

    for (const spark of sparks) {
      const drag = Math.exp(-1.6 * step);
      spark.vx *= drag;
      spark.vy = spark.vy * drag + 70 * step;
      spark.x += spark.vx * step;
      spark.y += spark.vy * step;
      spark.life -= step;
      pen.globalAlpha = Math.max(spark.life / spark.full, 0);
      pen.strokeStyle = spark.colour;
      pen.lineWidth = 2;
      pen.beginPath();
      pen.moveTo(spark.x, spark.y);
      pen.lineTo(spark.x - spark.vx * 0.07, spark.y - spark.vy * 0.07);
      pen.stroke();
    }
    pen.globalAlpha = 1;

    for (const paper of papers) {
      const drag = Math.exp(-1.5 * step);
      paper.vx *= drag;
      paper.vy = paper.vy * drag + height * 0.9 * step;
      paper.x += paper.vx * step;
      paper.y += paper.vy * step;
      paper.turn += paper.speed * step;
      pen.save();
      pen.translate(paper.x, paper.y);
      pen.rotate(paper.turn / 2);
      pen.scale(1, Math.cos(paper.turn));
      pen.fillStyle = paper.colour;
      pen.fillRect(-paper.size / 2, -paper.size / 3, paper.size, paper.size / 1.5);
      pen.restore();
    }

    sparks = sparks.filter((spark) => spark.life > 0);
    papers = papers.filter((paper) => paper.y < height + 20);
    if (sparks.length || papers.length || shells) frame = requestAnimationFrame(draw);
    else stop();
  }

  function stop() {
    cancelAnimationFrame(frame);
    canvas.remove();
    stopCurrent = () => {};
  }
  stopCurrent = stop;
}

export function stopCelebration() {
  stopCurrent();
}
