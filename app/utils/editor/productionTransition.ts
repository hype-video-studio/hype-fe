type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
const x = (b: Box) => b.left + b.width / 2;
const y = (b: Box) => b.top + b.height / 2;
const rect = ({ left, top, width, height }: Box) => ({
  left: left + 'px',
  top: top + 'px',
  width: width + 'px',
  height: height + 'px'
});
const ease = 'cubic-bezier(.2,.76,.22,1)';
const travel = 'cubic-bezier(.5,.02,.19,1)';

function contain(screen: Box, ratio: number): Box {
  const width = Math.min(screen.width, screen.height * ratio);
  const height = width / ratio;
  return {
    left: x(screen) - width / 2,
    top: y(screen) - height / 2,
    width,
    height
  };
}

// A single compositor surface holds the decoded frame while the editor video seeks.
// No encoding, pixel readback, extra player, or additional video download.
function liftFrame(video: HTMLVideoElement | null, layer: HTMLElement) {
  if (!video?.videoWidth || video.readyState < 2) return;
  const start = video.getBoundingClientRect();
  if (
    !start.width ||
    !start.height ||
    start.bottom <= 0 ||
    start.top >= innerHeight
  )
    return;
  const frame = document.createElement('canvas');
  frame.width = Math.min(video.videoWidth, 900);
  frame.height = Math.round(
    (frame.width * video.videoHeight) / video.videoWidth
  );
  const context = frame.getContext('2d');
  if (!context) return;
  try {
    context.drawImage(video, 0, 0, frame.width, frame.height);
  } catch {
    return;
  }
  frame.dataset.liftedVideo = '';
  Object.assign(frame.style, rect(start));
  layer.append(frame);
  return { frame, start };
}

export function liftProduction(
  thread: HTMLElement,
  main: HTMLElement,
  video: HTMLVideoElement | null
) {
  const column = thread
    .querySelector('[data-production-chat]')
    ?.getBoundingClientRect();
  const viewport = main.getBoundingClientRect();
  if (!column?.width || !viewport.height) return;
  const start = {
    left: column.left,
    top: viewport.top,
    width: column.width,
    height: viewport.height
  };
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.studioFlight = '';
  layer.style.clipPath = 'inset(' + viewport.top + 'px 0 0)';
  const film = liftFrame(video, layer);
  document.body.append(layer);
  const animations: Animation[] = [];
  const animate = (
    node: Element,
    frames: Keyframe[],
    ms: number,
    delay = 0,
    easing = ease
  ) => {
    const animation = node.animate(frames, {
      duration: ms,
      delay,
      easing,
      fill: 'both'
    });
    animations.push(animation);
    return animation;
  };
  Object.assign(thread.style, rect(start));
  thread.setAttribute('data-moving', '');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let editor: HTMLElement | undefined;
  const content = thread.querySelector<HTMLElement>('[data-chat-viewport]')!;

  function releaseThread() {
    thread.removeAttribute('data-moving');
    content.style.removeProperty('width');
    for (const name of ['top', 'left', 'width', 'height'])
      thread.style.removeProperty(name);
  }

  async function play(workspace: HTMLElement) {
    editor = workspace;
    const mobile = workspace.hasAttribute('data-mobile-tool');
    const panel = workspace.querySelector<HTMLElement>(
      mobile ? '[data-mobile-nav="chat"]' : '[data-pane="script"]'
    );
    const screen = workspace.querySelector<HTMLElement>(
      '[data-preview-screen]'
    );
    if (!panel || !screen) {
      releaseThread();
      return;
    }
    const end = panel.getBoundingClientRect();
    const preview = contain(
      screen.getBoundingClientRect(),
      film ? film.frame.width / film.frame.height : 9 / 16
    );
    if (!end.width || !preview.width) {
      releaseThread();
      return;
    }
    workspace.dataset.assembling = '';
    const edge = Math.min(
      start.width * 0.8,
      start.height * 0.88,
      mobile ? 300 : end.height * 1.14
    );
    const square = {
      left: x(start) - edge / 2,
      top: y(start) - edge / 2,
      width: edge,
      height: edge
    };
    const outline =
      '0 0 0 1px var(--color-system-blue-contrast), 0 16px 48px #05142e55, 0 0 25px color-mix(in srgb, var(--color-system-blue) 13%, transparent)';
    if (mobile) layer.dataset.narrow = '';
    content.style.width = (mobile ? start.width : end.width) + 'px';
    const messages = animate(
      content,
      [
        { opacity: 0, transform: 'translateY(-36px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ],
      380,
      80
    );
    const dock = animate(
      thread,
      [
        {
          ...rect(start),
          boxShadow: '0 0 0 1px transparent',
          opacity: 1,
          offset: 0
        },
        { ...rect(square), boxShadow: outline, opacity: 1, offset: 0.24 },
        { ...rect(square), boxShadow: outline, opacity: 1, offset: 0.34 },
        {
          ...rect(end),
          boxShadow: outline,
          opacity: mobile ? 0 : 1,
          offset: 0.92
        },
        {
          ...rect(end),
          boxShadow: '0 0 0 1px transparent',
          opacity: mobile ? 0 : 1,
          offset: 1
        }
      ],
      625,
      0,
      travel
    );
    if (film) {
      const move =
        'translate3d(' +
        (x(preview) - x(film.start)) +
        'px,' +
        (y(preview) - y(film.start)) +
        'px,0) scale(' +
        preview.width / film.start.width +
        ')';
      animate(
        film.frame,
        [
          { transform: 'none', borderRadius: '16px' },
          {
            transform: 'translateY(-8px) scale(1.025)',
            borderRadius: '18px',
            offset: 0.18
          },
          { transform: move, borderRadius: '0' }
        ],
        590,
        0,
        travel
      );
      animate(film.frame, [{ opacity: 1 }, { opacity: 0 }], 140, 670);
    }
    timer = setTimeout(() => populate(workspace, preview, mobile, 0), 180);
    await dock.finished;
    const anchor = content.getBoundingClientRect().bottom - 16;
    messages.cancel();
    dock.cancel();
    releaseThread();
    return mobile ? undefined : anchor;
  }

  // The real history stays on the same baseline as its floating panel.
  // Make room for the composer while the last thumbnails are settling.
  function reveal(host: HTMLElement, anchor: number) {
    const log = host.closest<HTMLElement>('[data-edit-log]');
    if (!log) return;
    const bottom = Math.min(anchor, log.getBoundingClientRect().bottom - 12);
    const shift = Math.max(0, bottom - host.getBoundingClientRect().bottom);
    // Move the messages inside their viewport so the top never flashes empty.
    for (const item of log.children) {
      animate(
        item,
        [
          {
            transform: 'translateY(' + shift + 'px)',
            opacity: item === host ? 1 : 0
          },
          { transform: 'none', opacity: 1 }
        ],
        345
      );
    }
    const footer = editor?.querySelector('[data-edit-footer]');
    if (footer)
      animate(
        footer,
        [
          { transform: 'translateY(35px)', opacity: 0 },
          { transform: 'none', opacity: 1 }
        ],
        270,
        65
      );
  }

  function populate(
    workspace: HTMLElement,
    preview: Box,
    mobile: boolean,
    waited: number
  ) {
    const list = workspace.querySelector<HTMLElement>('[data-scene-list]');
    const bounds = list?.getBoundingClientRect();
    const dock = workspace
      .querySelector('[data-mobile-nav="media"]')
      ?.getBoundingClientRect();
    if (
      waited < 180 &&
      (!list || (!workspace.dataset.filmstrip && !list.querySelector('img')))
    ) {
      timer = setTimeout(
        () => populate(workspace, preview, mobile, waited + 60),
        60
      );
      return;
    }
    if (!list || !bounds) return;
    const shots = Array.from(
      list.querySelectorAll<HTMLElement>('[data-shot-frame]')
    )
      .map((node) => ({ node, box: node.getBoundingClientRect() }))
      .filter(
        ({ box }) =>
          mobile ||
          (box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1)
      )
      .slice(0, mobile ? 4 : 7);
    shots.forEach(({ node, box }, i) => {
      const image = node.querySelector('img');
      const card = document.createElement('div');
      if (image?.naturalWidth) {
        card.style.backgroundImage = 'url(' + image.src + ')';
      } else if (workspace.dataset.filmstrip) {
        card.style.backgroundImage = 'url(' + workspace.dataset.filmstrip + ')';
        card.style.backgroundSize = node.style.backgroundSize;
        card.style.backgroundPosition = node.style.backgroundPosition;
      } else return;
      const target = mobile && dock ? dock : box;
      const spread = shots.length === 1 ? 0 : i / (shots.length - 1) - 0.5;
      const middleX = mobile
        ? x(preview) + spread * innerWidth * 0.67
        : (preview.left + x(box)) * 0.5 + 50 * spread;
      const middleY = mobile
        ? y(preview) + preview.height * 0.32 + Math.abs(spread) * 18
        : y(preview) + spread * Math.min(bounds.height * 0.84, 480);
      const at = (cx: number, cy: number, scale: number, angle: number) =>
        'translate3d(' +
        (cx - x(target)) +
        'px,' +
        (cy - y(target)) +
        'px,0) rotate(' +
        angle +
        'deg) scale(' +
        scale +
        ')';
      card.dataset.flyingShot = '';
      card.textContent = node.querySelector('span')?.textContent ?? '';
      Object.assign(card.style, rect(target));
      layer.append(card);
      const wait = 28 + i * (mobile ? 22 : 38);
      const flight = (mobile ? 675 : 562) - waited * 0.7;
      animate(
        card,
        [
          { opacity: 0, transform: at(x(preview), y(preview), 0.75, 0) },
          {
            opacity: 1,
            transform: at(
              middleX,
              middleY,
              mobile ? 1.24 : 1.44,
              spread * 19 - 4
            ),
            offset: 0.48
          },
          {
            opacity: 1,
            transform: at(
              middleX - 8,
              middleY + 4,
              mobile ? 1.24 : 1.38,
              spread * 18 - 3
            ),
            offset: mobile ? 0.78 : 0.63
          },
          { opacity: mobile ? 0 : 1, transform: mobile ? 'scale(.28)' : 'none' }
        ],
        flight,
        wait,
        travel
      );
      if (!mobile) {
        // Only the travelling image is visible until it reaches the matching row.
        animate(node, [{ opacity: 0 }, { opacity: 1 }], 70, wait + flight - 25);
        animate(card, [{ opacity: 1 }, { opacity: 0 }], 95, wait + flight);
      }
    });
  }

  function dispose() {
    clearTimeout(timer);
    for (const a of animations) a.cancel();
    layer.remove();
    editor?.removeAttribute('data-assembling');
    releaseThread();
  }
  return { play, reveal, dispose };
}
