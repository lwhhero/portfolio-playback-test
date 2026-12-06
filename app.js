/* Lazy-load timing adapted from the supplied Shohei Ohtaki reference.
   See THIRD-PARTY-NOTICES.txt for its MIT notice. */
(() => {
  'use strict';
  const data = window.PORTFOLIO;
  if (!data || !Array.isArray(data.projects)) return;
  const projects = data.projects;
  const grid = document.querySelector('#project-grid');
  const gallery = document.querySelector('#gallery-scroll');
  const count = document.querySelector('#work-count');
  const empty = document.querySelector('#gallery-empty');
  const filters = [...document.querySelectorAll('[data-filter]')];
  const dialog = document.querySelector('#project-dialog');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const allowHoverPreview = window.matchMedia('(any-hover: hover) and (prefers-reduced-motion: no-preference)');
  const loaders = new Map();
  const cards = new Map();
  let activeFilter = 'full-3d';
  let columns = 0;
  let previewSequence = projects;
  let activeProject = null;
  let lastFocused = null;
  let dialogGeneration = 0;
  let filteredProjects = projects;
  let hoverPreview = null;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function imageIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 32 26');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.5');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('placeholder-icon');
    svg.innerHTML = '<rect x="1" y="1" width="30" height="24" rx="3"/><path d="m3 21 8-9 7 7 4-5 7 7"/><circle cx="22" cy="7" r="2"/>';
    return svg;
  }

  function spinner() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 28 28');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke-width', '3');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('loading-spinner');
    svg.innerHTML = '<circle class="spinner-track" cx="14" cy="14" r="11" stroke="currentColor"/><circle cx="14" cy="14" r="11" stroke="currentColor" stroke-dasharray="20.73 69.12" stroke-linecap="round" transform="rotate(-90 14 14)"/>';
    return svg;
  }

  // Prime the first row. Later rows must intersect both the gallery and the page.
  class LazyCover {
    constructor(media, image, source) {
      this.media = media;
      this.image = image;
      this.source = source;
      this.state = 'idle';
      this.generation = 0;
      this.queueTimer = 0;
      this.revealTimer = 0;
      media.dataset.state = 'idle';
    }

    setState(state) {
      this.state = state;
      this.media.dataset.state = state;
      this.media.classList.toggle('is-loading', state === 'loading');
      this.media.classList.toggle('is-loaded', state === 'loaded');
      this.media.classList.toggle('has-error', state === 'error');
      this.media.setAttribute('aria-busy', String(state === 'loading' || state === 'queued'));
    }

    start() {
      if (this.state !== 'idle') return;
      const generation = ++this.generation;
      const immediate = this.media.dataset.firstRow === 'true';
      const column = Number(this.media.dataset.column);
      const delay = immediate || reduceMotion.matches ? 0 : column * 120;
      this.setState('queued');
      this.queueTimer = window.setTimeout(() => {
        if (generation !== this.generation || (!immediate && !isVisible(this.media))) {
          if (generation === this.generation) this.reset();
          return;
        }
        if (!immediate) this.setState('loading');
        const started = performance.now();
        this.image.onload = async () => {
          // Wait for pixels to decode as well as the actual load event.
          if (this.image.decode) {
            try { await this.image.decode(); } catch { /* onload already succeeded */ }
          }
          if (generation !== this.generation) return;
          const wait = immediate || reduceMotion.matches ? 0 : Math.max(0, 450 - (performance.now() - started));
          this.revealTimer = window.setTimeout(() => {
            if (generation !== this.generation) return;
            this.image.onload = this.image.onerror = null;
            this.setState('loaded');
          }, wait);
        };
        this.image.onerror = () => {
          if (generation !== this.generation) return;
          this.image.onload = this.image.onerror = null;
          this.setState('error');
        };
        this.image.src = this.source;
      }, delay);
    }

    reset() {
      ++this.generation;
      window.clearTimeout(this.queueTimer);
      window.clearTimeout(this.revealTimer);
      this.image.onload = this.image.onerror = null;
      this.image.removeAttribute('src');
      this.setState('idle');
    }

    retry() {
      this.reset();
      this.start();
    }
  }

  function isVisible(node) {
    if (node.closest('[hidden]')) return false;
    const rect = node.getBoundingClientRect();
    const panel = gallery.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 &&
      rect.top < Math.min(panel.bottom, window.innerHeight) && rect.bottom > Math.max(panel.top, 0);
  }

  function stopHoverPreview() {
    if (!hoverPreview) return;
    const { timer, video } = hoverPreview;
    hoverPreview = null;
    clearTimeout(timer);
    if (video) {
      video.pause();
      video.remove();
      video.removeAttribute('src');
      video.load();
    }
  }

  function startHoverPreview(media, source) {
    stopHoverPreview();
    if (!allowHoverPreview.matches || document.hidden || dialog.open) return;
    const preview = { media, video: null, timer: 0 };
    hoverPreview = preview;
    // Passing over a card on the way to another one should not fetch its movie.
    preview.timer = window.setTimeout(() => {
      if (!isVisible(media) || !media.matches(':hover')) {
        stopHoverPreview();
        return;
      }
      const video = el('video', 'thumbnail-preview');
      preview.video = video;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.tabIndex = -1;
      video.setAttribute('aria-hidden', 'true');
      video.addEventListener('playing', () => video.classList.add('is-playing'), { once: true });
      const onFailure = () => { if (hoverPreview === preview) stopHoverPreview(); };
      video.addEventListener('error', onFailure, { once: true });
      media.querySelector('img').after(video);
      video.src = source;
      video.play().catch(onFailure);
    }, 140);
  }

  function checkHoverPosition() {
    if (hoverPreview && (!hoverPreview.media.matches(':hover') || !isVisible(hoverPreview.media))) stopHoverPreview();
  }

  allowHoverPreview.addEventListener('change', stopHoverPreview);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopHoverPreview(); });
  window.addEventListener('pagehide', stopHoverPreview);

  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const entry of entries) {
      const loader = loaders.get(entry.target);
      if (!loader || entry.target.dataset.firstRow === 'true' || entry.target.closest('[hidden]')) continue;
      if (entry.isIntersecting && isVisible(entry.target)) loader.start();
      // Reset only after exiting BELOW the viewport. Leaving at the top keeps
      // already viewed work in place. Re-entry reuses the browser's cache.
      else if (entry.boundingClientRect.top >= Math.min(window.innerHeight, gallery.getBoundingClientRect().bottom) && loader.state !== 'idle') loader.reset();
    }
  }, { root: null, rootMargin: '0px', threshold: [0, .001] }) : null;

  const fragment = document.createDocumentFragment();
  for (const project of projects) {
    const article = el('article', 'work-card');
    article.dataset.id = project.id;
    article.dataset.category = project.category;
    const media = el('button', 'work-media');
    media.type = 'button';
    media.dataset.project = project.id;
    if (project.videoSrc) {
      media.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') startHoverPreview(media, project.previewSrc || project.videoSrc);
      });
      media.addEventListener('pointerleave', () => {
        if (hoverPreview?.media === media) stopHoverPreview();
      });
    }
    media.setAttribute('aria-label', project.videoSrc ? `播放${project.title}` : `查看${project.title}项目画面`);
    const image = el('img');
    image.alt = `${project.title} — ${project.categoryLabel}`;
    image.width = 1440;
    image.height = 810;
    image.decoding = 'async';
    // Intentionally no src/loading="lazy": our observer owns request timing.
    const action = el('span', 'media-action', project.videoSrc ? '播放影片 ' : '查看画面 ');
    action.append(el('span', '', project.videoSrc ? '▶' : '+'));
    action.setAttribute('aria-hidden', 'true');
    const error = el('span', 'error-message', '图片暂未载入 · 点击重试');
    const mediaLabel = project.images?.length ? `${project.images.length} 张图片` : project.duration;
    media.append(imageIcon(), spinner(), image, el('span', 'duration', mediaLabel), action, error);
    const caption = el('div', 'work-caption');
    const title = el('h3');
    const titleButton = el('button', 'caption-button', project.title);
    titleButton.type = 'button';
    titleButton.dataset.project = project.id;
    title.append(titleButton);
    caption.append(title, el('span', 'work-category', project.subject || project.categoryLabel));
    article.append(media, caption);
    fragment.append(article);
    cards.set(project.id, article);
    loaders.set(media, new LazyCover(media, image, project.cover));
  }
  grid.append(fragment);

  function updateGrid() {
    stopHoverPreview();
    filteredProjects = projects.filter(project => project.category === activeFilter);
    grid.hidden = filteredProjects.length === 0;
    empty.hidden = filteredProjects.length > 0;
    if (!empty.hidden) {
      const label = filters.find(button => button.dataset.filter === activeFilter).firstChild.textContent.trim();
      empty.querySelector('.empty-title').textContent = `${label} · 整理中`;
    }
    columns = Number(getComputedStyle(grid).getPropertyValue('--columns')) || 1;
    const positions = new Map(filteredProjects.map((project, index) => [project.id, index]));
    for (const project of projects) {
      const card = cards.get(project.id);
      const media = card.querySelector('.work-media');
      const position = positions.get(project.id);
      card.hidden = position == null;
      const firstRow = position != null && position < columns;
      const loader = loaders.get(media);
      if (firstRow !== (media.dataset.firstRow === 'true') && loader.state !== 'loaded') loader.reset();
      media.dataset.firstRow = String(firstRow);
      media.dataset.column = String((position || 0) % columns);
      if (observer) observer.unobserve(media);
      if (card.hidden) loader.reset();
      else if (firstRow) loader.start();
      else if (observer) observer.observe(media);
    }
    filters.forEach(button => {
      const selected = button.dataset.filter === activeFilter;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
      const total = projects.filter(project => project.category === button.dataset.filter).length;
      button.querySelector('sup').textContent = total;
    });
    requestAnimationFrame(() => {
      checkViewport();
      updateRange();
    });
  }

  function updateRange() {
    if (!filteredProjects.length) {
      count.textContent = '0 件作品';
      return;
    }
    const bounds = gallery.getBoundingClientRect();
    let first = 0;
    let last = 0;
    filteredProjects.forEach((project, index) => {
      const card = cards.get(project.id).getBoundingClientRect();
      if (card.bottom <= bounds.top || card.top >= bounds.bottom) return;
      if (!first) first = index + 1;
      last = index + 1;
    });
    const range = first === last ? String(first) : `${first}–${last}`;
    count.textContent = `${range} / ${filteredProjects.length}`;
  }

  function checkViewport() {
    for (const [media, loader] of loaders) {
      if (media.closest('[hidden]') || media.dataset.firstRow === 'true') continue;
      const rect = media.getBoundingClientRect();
      if (isVisible(media)) loader.start();
      else if (rect.top >= Math.min(window.innerHeight, gallery.getBoundingClientRect().bottom) && loader.state !== 'idle') loader.reset();
    }
  }

  filters.forEach(button => button.addEventListener('click', () => {
    if (activeFilter === button.dataset.filter) return;
    activeFilter = button.dataset.filter;
    gallery.scrollTop = 0;
    updateGrid();
    updateProgress();
  }));
  let galleryFrame = 0;
  gallery.addEventListener('scroll', () => {
    if (galleryFrame) return;
    galleryFrame = requestAnimationFrame(() => {
      galleryFrame = 0;
      checkHoverPosition();
      updateRange();
      if (!observer) checkViewport();
    });
  }, { passive: true });

  function showProject(id) {
    const project = projects.find(item => item.id === id);
    if (!project) return;
    stopHoverPreview();
    activeProject = project;
    const generation = ++dialogGeneration;
    const host = document.querySelector('#dialog-media');
    const oldVideo = host.querySelector('video');
    if (oldVideo) { oldVideo.pause(); oldVideo.removeAttribute('src'); oldVideo.load(); }
    host.replaceChildren();
    const isGraphic = Boolean(project.images?.length);
    dialog.classList.toggle('is-graphic', isGraphic);
    const details = dialog.querySelector('.dialog-details');
    if (isGraphic) host.before(details);
    else host.after(details);
    if (project.videoSrc) {
      const video = el('video');
      video.controls = true;
      video.playsInline = true;
      video.preload = 'none';
      video.poster = project.cover;
      video.src = project.videoSrc;
      video.setAttribute('aria-label', project.title);
      host.append(video);
      video.addEventListener('error', () => {
        if (generation !== dialogGeneration) return;
        const notice = el('p', 'muted', '视频暂时无法播放，请检查视频文件路径。');
        notice.style.padding = '20px';
        host.append(notice);
      }, { once: true });
    } else if (isGraphic) {
      for (const [index, item] of project.images.entries()) {
        const frame = el('div', 'graphic-image');
        const image = el('img');
        image.src = item.src;
        image.alt = item.alt || `${project.title} · ${index + 1}`;
        image.width = item.width;
        image.height = item.height;
        image.loading = index === 0 ? 'eager' : 'lazy';
        image.decoding = 'async';
        frame.append(image);
        host.append(frame);
      }
    } else {
      const image = el('img');
      image.src = project.cover;
      image.alt = `${project.title}项目封面`;
      image.width = 1440;
      image.height = 810;
      host.append(image);
    }
    document.querySelector('#dialog-title').textContent = project.title;
    document.querySelector('#dialog-english').textContent = project.english;
    document.querySelector('#dialog-category').textContent = project.categoryLabel;
    document.querySelector('#dialog-description').textContent = project.description;
    document.querySelector('#dialog-duration-label').textContent = isGraphic ? '图片数量' : '项目片长';
    document.querySelector('#dialog-duration').textContent = isGraphic ? `${project.images.length} 张` : project.duration;
    document.querySelector('#dialog-mode').textContent = isGraphic ? '向下滚动查看图片' : project.videoSrc ? '完整视频' : '视频封面预览';
    if (!dialog.open) previewSequence = filteredProjects.includes(project) ? filteredProjects : projects;
    const position = previewSequence.indexOf(project);
    document.querySelector('#dialog-position').textContent = `${String(position + 1).padStart(2, '0')} / ${String(previewSequence.length).padStart(2, '0')}`;
    if (!dialog.open) {
      lastFocused = document.activeElement;
      dialog.showModal();
      document.body.classList.add('dialog-open');
    }
    dialog.scrollTop = 0;
    const player = host.querySelector('video');
    if (player) {
      player.play().catch(() => {
        // Native controls remain available if the browser requires another tap.
      });
    }
  }

  function nextProject(direction) {
    if (!activeProject) return;
    const sequence = previewSequence;
    const position = sequence.findIndex(item => item.id === activeProject.id);
    showProject(sequence[(position + direction + sequence.length) % sequence.length].id);
  }

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-project]');
    if (!button) return;
    const loader = loaders.get(button);
    if (loader && loader.state === 'error') { loader.retry(); return; }
    showProject(button.dataset.project);
  });
  document.querySelector('.close-dialog').addEventListener('click', () => dialog.close());
  document.querySelector('#prev-project').addEventListener('click', () => nextProject(-1));
  document.querySelector('#next-project').addEventListener('click', () => nextProject(1));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    ++dialogGeneration;
    const video = dialog.querySelector('video');
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    document.querySelector('#dialog-media').replaceChildren();
    document.body.classList.remove('dialog-open');
    activeProject = null;
    if (lastFocused && lastFocused.isConnected) lastFocused.focus({ preventScroll: true });
  });
  document.addEventListener('keydown', event => {
    if (!dialog.open || event.target.closest('video')) return;
    if (event.key === 'ArrowRight') { event.preventDefault(); nextProject(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); nextProject(-1); }
  });

  function updateProgress() {
    const total = document.documentElement.scrollHeight - window.innerHeight;
    const progress = total > 0 ? Math.max(0, Math.min(1, window.scrollY / total)) : 0;
    document.querySelector('.reading-progress').style.width = `${progress * 100}%`;
  }
  let scrollPending = false;
  window.addEventListener('scroll', () => {
    if (scrollPending) return;
    scrollPending = true;
    requestAnimationFrame(() => {
      scrollPending = false;
      checkHoverPosition();
      updateProgress();
      if (!observer) checkViewport();
    });
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (columns !== Number(getComputedStyle(grid).getPropertyValue('--columns'))) updateGrid();
    else checkViewport();
    updateRange();
    updateProgress();
  });

  document.querySelector('#about-intro').textContent = data.intro || '专注三维产品动画与视觉表达。';
  if (data.bio) document.querySelector('#about-bio').textContent = data.bio;
  if (data.email) {
    const link = document.querySelector('#contact-link');
    link.href = `mailto:${data.email}`;
    link.hidden = false;
    if (!data.bio) document.querySelector('#about-bio').hidden = true;
  }
  updateGrid();
  updateProgress();
})();
