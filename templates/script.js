/** What the device can do: a mouse (hover and a fine pointer), and whether it is fine to move things around */
const hover_pointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches,
      motion_ok = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Tooltips are for the mouse: on a touch screen a tap would show one for a second, which tells nothing new */
const tooltip_options = { trigger: hover_pointer ? 'hover focus' : 'manual' };

/** EMAIL REVEAL */
let email_placeholder = null;  // pill placeholder of the about card, see init_email_placeholder()
const EMAIL_LOCAL = { es: 'contacto', en: 'hi' };   // what goes before the @, by language
/** Reveals the address of one link (the others stay as they are), or of all of them (link = null, for printing) */
function reveal_email(animate = true, link = null) {
    const links = link ? [link] : Array.from(document.querySelectorAll('.mailto_link'));
    links.forEach(l => {
        l.dataset.revealed = '1';
        if (!l.classList.contains('contact-mail'))
            remove_tooltip(l);      // at once: the address takes a moment to show
    });
    const show = () => translate(curr_lang());
    if (email_placeholder && links.includes(document.querySelector('#about .mailto_link'))) {
        if (animate) {
            email_placeholder.reveal(EMAIL_LOCAL[curr_lang()], show);
            return;
        }
        email_placeholder.finish();
    }
    show();
}

/** Removes the tooltip of an element for good (dispose() gives the title back, and the browser would show it) */
function remove_tooltip(elem) {
    const tooltip = bootstrap.Tooltip.getInstance(elem);
    if (tooltip)
        tooltip.dispose();
    ['title', 'data-bs-original-title', 'data-bs-toggle', 'data-bs-placement'].forEach(name => elem.removeAttribute(name));
}

// The links that act as buttons (the address that is not revealed yet) are activated with Enter or Space too
document.addEventListener('keydown', e => {
    const link = e.target.closest && e.target.closest('.mailto_link[role="button"]');
    if (link && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        link.click();
    }
});

/** TRANSLATION **/
import { EN, ES } from './strings.js?{{ hashes.strings|default("") }}';
const translations = {
    'en': EN,
    'es': ES
};
const HTML_HARDCODED_LANG = document.documentElement.lang,      // English everywhere but at /es
      IS_HOME = !!document.getElementById('about'),
      DEBUG = false;
let loaded_hardcoded_lang = false;
function curr_lang() {
    return document.documentElement.lang.substring(0, 2).toLowerCase();
}
/**
 * The pages are in English and strings.js has the Spanish, so they can be switched at once. Only /es is in Spanish:
 * there, the English is taken from the page that has it, the one at /
 */
let english = null;
function load_strings(lang) {
    if (lang !== 'en' || HTML_HARDCODED_LANG === 'en')
        return Promise.resolve();
    english = english || fetch('/').then(response => {
        if (!response.ok)
            throw new Error(response.status);
        return response.text();
    }).then(html => {
        new DOMParser().parseFromString(html, 'text/html').querySelectorAll('[data-string]').forEach(elem => {
            EN[elem.dataset.string] = elem.innerHTML;
        });
    }).catch(error => {
        english = null;     // to try again next time
        throw error;
    });
    return english;
}
/** The language goes with the visitor from page to page. What the switch says is kept for the next visits too */
function save_lang(lang, next_visits) {
    try {
        sessionStorage.lang = lang;
        if (next_visits)
            localStorage.lang = lang;
    } catch (error) {}      // (a browser that does not let pages save anything)
}
function saved_lang() {
    try {
        return sessionStorage.lang || localStorage.lang;
    } catch (error) {
        return null;
    }
}
/** The language to open the page in: the home page has an address for each one, the blog takes the one of the visitor */
function first_lang() {
    const asked = new URLSearchParams(window.location.search).get('lang');
    return IS_HOME ? HTML_HARDCODED_LANG : (asked || saved_lang()) === 'es' ? 'es' : 'en';
}
let callbackActiveFilter = null;
function translate(lang = 'en') {
    if (!loaded_hardcoded_lang) {
        if (translations[HTML_HARDCODED_LANG] === undefined)
            translations[HTML_HARDCODED_LANG] = {};
        Object.assign(translations[HTML_HARDCODED_LANG], {
            'description': document.querySelector('meta[name="description"]').getAttribute("content")
        });
    }
    lang = lang.substring(0, 2).toLowerCase();
    if (translations[lang] === undefined)
        return;
    document.documentElement.lang = lang;
    let strings = translations[lang],
        list_translate = document.querySelectorAll('[data-string]');
    if (IS_HOME)        // (those of the blog are only in English)
        document.querySelector('meta[name="description"]').setAttribute("content", strings['description']);
    document.getElementById('lang-switch').checked = lang !== 'es';
    document.querySelectorAll('a[href="/"], a[href="/es"]').forEach(link => link.setAttribute('href', lang === 'es' ? '/es' : '/'));
    document.querySelectorAll('.btn-close').forEach(button => button.setAttribute('aria-label', strings['close']));
    for (let i=0; i < list_translate.length; i++) {
        let elem_translate = list_translate[i],
            string_name = elem_translate.getAttribute("data-string");
        if (!loaded_hardcoded_lang)
            translations[HTML_HARDCODED_LANG][string_name] = elem_translate.innerHTML;
        if (string_name === 'email_addr') {     // each link shows its own: revealed or not
            const owner = elem_translate.closest('.mailto_link'),
                  revealed = owner ? owner.dataset.revealed === '1' : !!document.querySelector('.mailto_link[data-revealed="1"]');
            elem_translate.innerHTML = revealed ? EMAIL_LOCAL[lang] : strings[string_name];
        } else if (strings[string_name] !== undefined)
            elem_translate.innerHTML = strings[string_name];
        else if (DEBUG)
            console.log("Translation not found for " + string_name)
    }
    document.querySelectorAll('.mailto_link').forEach(elem => {
        const email_revealed = elem.dataset.revealed === '1';
        elem.classList.toggle('revealed', email_revealed);   // the one of the contact section unfolds into the address
        if (email_revealed) {
            elem.removeAttribute('role');
            elem.removeAttribute('tabindex');
            elem.removeAttribute('aria-label');
            if (!elem.hasAttribute('href')) {
                setTimeout(() => {
                    elem.href = 'mailto:' + EMAIL_LOCAL[lang] + '@jorgebruned.com';
                    elem.target = '_blank';
                    elem.onclick = null;
                    if (elem.classList.contains('contact-mail')) {
                        const tooltip = bootstrap.Tooltip.getOrCreateInstance(elem, tooltip_options);
                        tooltip.hide();
                        elem.setAttribute('data-bs-original-title', strings['send_email']);
                    }
                }, 50); // Delay 50ms
            } else {   
                elem.href = 'mailto:' + EMAIL_LOCAL[lang] + '@jorgebruned.com';
            }
        } else {
            elem.removeAttribute('href');
            elem.onclick = () => reveal_email(true, elem);
            if (elem.classList.contains('contact-mail')) {
                elem.setAttribute('role', 'button');
                elem.setAttribute('tabindex', '0');
            }
            // The one of the about card only shows the address; the one of the contact section reads the same before and after
            const label = strings[elem.classList.contains('contact-mail') ? 'send_email' : 'reveal_email'];
            elem.setAttribute('aria-label', label);
            // (once there is a tooltip, a title would show up next to it)
            elem.setAttribute(bootstrap.Tooltip.getInstance(elem) ? 'data-bs-original-title' : 'title', label);
            elem.setAttribute('data-bs-toggle', 'tooltip');
            elem.setAttribute('data-bs-placement', 'bottom');
        }
    });
    loaded_hardcoded_lang = true;
    fit_role();
    if (callbackActiveFilter !== null)
        callbackActiveFilter();
}

/**
 * LANGUAGE SWITCH: the text that is on screen goes out of focus and fades, the new language is put in (all of the
 * page at once, translate() does that), and the text comes back into focus, from the top of the screen downwards.
 * All the text on screen goes through it, also the words that are the same in both languages, so that a line does not
 * change half of its words, and so do the icons and the placeholder that sit in the middle of that text. Not the
 * language switch itself, nor my name, nor the years of the timeline. Text that is not visible (below the fold,
 * shown only on hover, still revealing itself) just changes.
 * What changes place or size because of the words (menu icons, category picker, height of the timeline cards) glides to
 * its new place instead of jumping.
 */
const SWITCH = { out: 170, in: 300, spread: 160, blur: '6px', glide: 340 };   // ms, ms, ms from top to bottom of the screen, px, ms
const SWITCH_STILL = '.lang-switch, #about h1, .navbar-brand, .timeline-box .date, [aria-hidden="true"], script, style, noscript, textarea';
let switching = null;   // the switch that is running: { animations }
const on_screen = el => {
    const r = el.getBoundingClientRect(), height = window.innerHeight;
    if (!r.width || !r.height || r.bottom < -50 || r.top > height + 50)
        return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
        const c = getComputedStyle(e);
        if (c.visibility === 'hidden' || +c.opacity < 0.05)
            return false;   // hidden until hovered, still revealing itself...
    }
    return true;
};
/** The elements that hold the text on screen, none inside another: what translate() rewrites, or else the text's own parent */
function text_on_screen() {
    const chosen = [];
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: n => n.nodeValue.trim() && !n.parentElement.closest(SWITCH_STILL) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
    });
    const add = el => {
        if (chosen.some(c => c.contains(el)) || !on_screen(el))
            return;
        for (let k = chosen.length - 1; k >= 0; k--)
            if (el.contains(chosen[k]))
                chosen.splice(k, 1);
        chosen.push(el);
    };
    for (let n = words.nextNode(); n; n = words.nextNode()) {
        let el = n.parentElement;
        for (let e = el; e; e = e.parentElement)
            if (e.hasAttribute('data-string'))
                el = e;   // translate() replaces what is inside it, so the animation has to be on it
        add(el);
    }
    // What sits among the text and has none of its own: the icon of a button, the placeholder of the email, the
    // whole of a project link (its underline and arrow are not text)
    const among = Array.from(chosen).flatMap(el => Array.from(el.parentElement.children).filter(c => c.matches('i') && !c.closest('#navbar')));
    among.concat(Array.from(document.querySelectorAll('.email-pill, .project-link'))).forEach(add);
    // A list item whose text is all in elements of its own would leave its bullet behind
    chosen.map(el => el.closest('li')).filter(li => li && !li.closest('#navbar')).forEach(add);
    return chosen;
}
async function switch_language(lang) {
    const button = document.getElementById('lang-switch'), wanted = button.checked;
    try {
        await load_strings(lang);
    } catch (error) {       // no connection: it stays in the language it was
        button.checked = curr_lang() !== 'es';
        return;
    }
    if (button.checked !== wanted)
        return;             // switched back while it was loading
    save_lang(lang, true);
    if (IS_HOME)        // the address goes with the language
        history.replaceState(history.state, '', (lang === 'es' ? '/es' : '/') + window.location.search + window.location.hash);
    if (switching)
        switching.animations.forEach(a => a.cancel());   // a switch that was still running
    if (!Element.prototype.animate || document.readyState !== 'complete'
        || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        switching = null;
        translate(lang);
        return;
    }
    const job = switching = { animations: [] }, els = text_on_screen();
    const go = (el, frames, options) => {
        const a = el.animate(frames, options);
        job.animations.push(a);
        return a.finished;
    };
    const blur = (frames, duration, easing, spread) => Promise.allSettled(els.map(el => {
        const delay = spread ? Math.max(0, Math.min(1, el.getBoundingClientRect().top / window.innerHeight)) * SWITCH.spread : 0;
        return go(el, frames, { duration, easing, delay, fill: 'both' });
    }));
    await blur([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: `blur(${SWITCH.blur})` }], SWITCH.out, 'ease-in', false);
    if (switching !== job)
        return;   // another switch took over
    // What moves or changes size with the words: measured before and after the new text goes in
    const icons = Array.from(document.querySelectorAll('#navbar .nav-link > i')).filter(i => i.getClientRects().length),
          cards = Array.from(document.querySelectorAll('.timeline-box-inner')),
          at = new Map(icons.map(i => [i, i.getBoundingClientRect()])),
          tall = new Map(cards.map(c => [c, c.getBoundingClientRect().height])),
          tabs = Array.from(document.querySelectorAll('.portfolio-filter')),
          wide = new Map(tabs.map(t => [t, t.getBoundingClientRect().width])),
          pill = document.querySelector('.filter-pill'),
          pillWas = pill && { left: pill.offsetLeft + 'px', width: pill.offsetWidth + 'px' },
          bar = document.querySelector('.nav-indicator'),
          barWas = bar && bar.getClientRects().length ? bar.getBoundingClientRect() : null;
    if (barWas)
        bar.style.transition = 'none';   // the underline is carried by the glide below, not by its own transition
    if (pill)
        pill.style.transition = 'none';  // the same
    translate(lang);
    const glides = [];
    const glide = { duration: SWITCH.glide, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
    if (barWas) {
        window.dispatchEvent(new Event('relayout'));   // it finds its place under the new words now
        const now = bar.getBoundingClientRect(), dx = barWas.left - now.left, dy = barWas.top - now.top;
        bar.style.transition = '';
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)
            glides.push(go(bar, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], glide));
    }
    icons.forEach(i => {
        const was = at.get(i), now = i.getBoundingClientRect(), dx = was.left - now.left, dy = was.top - now.top;
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)
            glides.push(go(i, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], glide));
    });
    cards.forEach(c => {
        const was = tall.get(c), now = c.getBoundingClientRect().height;
        if (Math.abs(was - now) > 1)
            glides.push(go(c, [{ height: was + 'px' }, { height: now + 'px' }], glide));
    });
    // The categories of the grid, and with them the picker, which is as wide as they are
    const widths = tabs.map(t => t.getBoundingClientRect().width);   // (all measured before the first one moves)
    if (pill)
        glides.push(go(pill, [pillWas, { left: pill.offsetLeft + 'px', width: pill.offsetWidth + 'px' }], glide));
    tabs.forEach((t, i) => glides.push(go(t, [{ flex: 'none', width: wide.get(t) + 'px' }, { flex: 'none', width: widths[i] + 'px' }], glide)));
    await Promise.allSettled(glides.concat(blur([{ opacity: 0, filter: `blur(${SWITCH.blur})` }, { opacity: 1, filter: 'blur(0)' }], SWITCH.in, 'ease-out', true)));
    if (switching !== job)
        return;
    job.animations.forEach(a => a.cancel());
    if (pill)
        pill.style.transition = '';
    switching = null;
}

/** ANIMATIONS **/
const THRESHOLD_SCROLL_ANIMATIONS = 20;
const SLIDE_UP = 100;   // how far below its place an .animate-up element starts (see style.css)

/** Top of an element where it will end up: inside an .animate-up that has not slid in yet it is still SLIDE_UP lower */
function final_top(elem) {
    let top = elem.getBoundingClientRect().top + window.scrollY;
    for (let a = elem.parentElement; a; a = a.parentElement)
        if (a.classList.contains('animate-up') && !a.classList.contains('animated'))
            top -= SLIDE_UP;
    return top;
}

/** Whether the page has been scrolled down to an element, `margin` px above the bottom edge: it comes in once it is that far in */
function is_visible (elem, margin = 0) {
    return window.scrollY - THRESHOLD_SCROLL_ANIMATIONS + window.innerHeight - margin >= final_top(elem);
}

/** INITIALIZE ELEMENTS AND LISTENERS **/
window.addEventListener('load', () => {
    // Get user language and translate
    document.getElementById('lang-switch').onchange = () => {
        switch_language(document.getElementById('lang-switch').checked ? 'en' : 'es');
    }
    if (IS_HOME)
        save_lang(first_lang(), false);
    translate(first_lang());
    setTimeout(() => load_strings('en').catch(() => {}), 2000);     // ready for the switch (only does something at /es)

    // Scroll animations (navbar and animate-*)
    let animated = Array.prototype.slice.call(document.querySelectorAll("[class*='animate-']")),
        know_bars = Array.prototype.slice.call(document.getElementsByClassName("bar-fill"));
    const navbar = document.getElementsByClassName('navbar-top')[0];
    const btn_scroll_top = document.getElementById('btn-scroll-top');

    // What comes in while scrolling has to be a bit inside the screen; what is already there when the page opens
    // (the heading and the first cards, even if only their top shows) comes in at once
    const enter_margin = () => Math.min(120, Math.round(window.innerHeight * 0.14));
    function animate_on_scroll(animate_all = false, margin = enter_margin()) {
        // Animate navbar and toggle scroll top button
        let scroll_top = window.scrollY;
        if (navbar) {
            if (scroll_top > 0 && navbar.classList.contains('navbar-top')) {
                navbar_morph(() => navbar.classList.remove('navbar-top'));
                btn_scroll_top.classList.remove('hidden-right');
            } else if (scroll_top === 0 && !navbar.classList.contains('navbar-top')) {
                navbar_morph(() => navbar.classList.add('navbar-top'));
                btn_scroll_top.classList.add('hidden-right');
            }
        }
        if (btn_scroll_top) {
            if (scroll_top > 0 && btn_scroll_top.classList.contains('hidden-right')) {
                btn_scroll_top.classList.remove('hidden-right');
            } else if (scroll_top === 0 && !btn_scroll_top.classList.contains('hidden-right')) {
                btn_scroll_top.classList.add('hidden-right');
            }
        }

        // Animate classes animate-*: first decide what comes in, then add the class (adding it to a parent moves what
        // is measured inside it)
        // data-animate-with="selector": it comes in together with another element (a header with its first card)
        const target = elem => elem.dataset.animateWith && document.querySelector(elem.dataset.animateWith) || elem;
        animated.filter(elem => animate_all || is_visible(target(elem), margin)).forEach(elem => elem.classList.add('animated'));
        animated = animated.filter(elem => !elem.classList.contains('animated'));

        // Animate knowledge bars
        know_bars.forEach((elem, i) => {
            if (animate_all || is_visible(elem)) {   // (the bars fill as soon as they show, without the margin)
                elem.style = 'width:' + elem.getAttribute('data-width');
            }
        });
        know_bars = know_bars.filter(elem => elem.style.width !== '0%');
    }

    // The links to the top of the page (the name, the first item of the menu, the round button) scroll there instead
    // of going to an anchor, and take the section out of the address
    document.querySelectorAll('a[href="#"]').forEach(link => link.addEventListener('click', e => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: motion_ok ? 'smooth' : 'auto' });
        if (window.location.hash)       // no section any more
            history.pushState(null, '', window.location.pathname + window.location.search);
        link.blur();
    }));

    // Animate when the user scrolls
    animate_on_scroll(false, 0);
    let scroll_frame = 0;   // once per frame at most
    window.addEventListener('scroll', () => {
        scroll_frame = scroll_frame || requestAnimationFrame(() => { scroll_frame = 0; animate_on_scroll(); });
    }, { passive: true });

    // Initialize Isotope JS (the current implementation only allows one filter group per page)
    const grid = document.querySelector('.grid'), filter = grid && new Isotope(grid, {
        itemSelector: '.grid-item',
        layoutMode: 'masonry',
        masonry: {
            columnWidth: '.grid-item-small'
            //,fitWidth: true
        }
    }), indicator = document.getElementById("portfolio-tag-indicator");
    function moveIndicator(left, width) {
        indicator.style.left = left + "px";
        indicator.style.width = width + "px";
    }
    function setActiveFilter(elem = null) {
        let currActive = document.getElementsByClassName("portfolio-filter active")[0];
        if (currActive == null)
            currActive = document.getElementsByClassName("portfolio-filter")[0];
        if (elem === null)
            elem = currActive;
        if (elem == null)
            return;
        filter.arrange({ filter: elem.getAttribute('data-filter') });
        moveIndicator(elem.offsetLeft, elem.offsetWidth);
        if (currActive != null)
            currActive.classList.remove("active");
        elem.classList.add("active");
    }
    // The font arriving, another language...: the categories change size and the pill follows
    if (window.ResizeObserver) {
        const sizes = new ResizeObserver(() => {
            const active = document.querySelector('.portfolio-filter.active');
            if (active)
                moveIndicator(active.offsetLeft, active.offsetWidth);
        });
        document.querySelectorAll('.portfolio-filter').forEach(btn => sizes.observe(btn));
    }
    Array.prototype.slice.call(document.getElementsByClassName("portfolio-filter")).forEach(elem => {
        elem.onclick = () => { setActiveFilter(elem); }
    });

    // Handle initial selection if provided in URL
    function idify(url) {
        return url.replace(/-/g, '_');
    }
    const hash_url = window.location.hash.substr(1),
          filter_selected_url = document.querySelectorAll('.portfolio-filter[data-filter=".' + idify(hash_url) + '"]');
    if (filter_selected_url.length === 1)
        setActiveFilter(filter_selected_url[0]);
    else
        setActiveFilter();

    // Handle window resize and set callback for translation
    window.addEventListener('resize', () => setActiveFilter());
    callbackActiveFilter = setActiveFilter;

    // Modal fix and lazy load media on modal show
    /**
     * Loads a picture or a video (data-lazy-src): it fades in over the spinner of its container when it is ready, and
     * if it does not arrive (an error, or an iframe that does not load in 20 s) the container shows an error with a
     * button to try again. Returns a promise that resolves when it has loaded or failed.
     */
    const MEDIA_TIMEOUT = 20000;
    function media_strings() {
        const t = translations[curr_lang()] || {}, es = translations.es || {};
        return { error: t.media_error || es.media_error, retry: t.media_retry || es.media_retry };
    }
    function show_media_error(box, retry) {
        let err = box.querySelector(':scope > .media-error');
        if (!err) {
            err = document.createElement('div');
            err.className = 'media-error';
            err.setAttribute('role', 'alert');
            err.innerHTML = '<span data-string="media_error"></span><button type="button" class="media-retry"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v4.5h-4.5"/></svg><span class="visually-hidden" data-string="media_retry"></span></button>';
            box.appendChild(err);
        }
        const text = media_strings();
        err.querySelector('[data-string="media_error"]').textContent = text.error;
        err.querySelector('[data-string="media_retry"]').textContent = text.retry;
        err.querySelector('button').onclick = retry;
        box.classList.add('media-failed');
    }
    function start_loading(elem) {
        const box = elem.closest('.media-container, .portfolio-figure') || elem.parentElement;
        return new Promise(resolve => {
            let timer = 0;
            const settle = ok => {
                clearTimeout(timer);
                if (ok) {
                    box.classList.remove('media-failed');   // (a video that came in after the time was up)
                    elem.classList.add('loaded');
                } else {
                    show_media_error(box, () => { box.classList.remove('media-failed'); start_loading(elem); });
                    elem.removeAttribute('src');   // no broken picture on top of the message
                }
                resolve(ok);
            };
            box.classList.remove('media-failed');
            elem.classList.remove('loaded');
            if (elem.tagName === 'IMG') {
                elem.addEventListener('error', () => settle(false), { once: true });
                elem.src = elem.dataset.src;
                // (decoded first, so that it fades in whole; the error is reported by the event above)
                if (elem.decode)
                    elem.decode().then(() => settle(true), () => {});
                else
                    elem.addEventListener('load', () => settle(true), { once: true });
            } else {
                elem.addEventListener('load', () => settle(true), { once: true });
                timer = setTimeout(() => settle(false), MEDIA_TIMEOUT);
                elem.src = elem.dataset.src;
            }
        });
    }
    function lazy_load(elem) {
        if (elem.getAttribute('data-lazy-src') == null)
            return Promise.resolve(true);
        let src = elem.getAttribute('data-lazy-src');
        if (src.indexOf('youtube') > -1)    // to pause the video when the window closes (the API is asked by message)
            src += (src.indexOf('?') > -1 ? '&' : '?') + 'enablejsapi=1';
        if (DEBUG)
            console.log("Lazy loading " + src);
        elem.dataset.src = src;
        elem.removeAttribute('data-lazy-src');
        return start_loading(elem);
    }
    // Once the page is ready and the browser is idle, the pictures of the project windows are fetched, one at a time and
    // in the background, so that they are there when a window opens. The videos (an iframe each, a whole player) are
    // only started when the pointer or a finger goes to their card, and then they are ready before the click arrives.
    (function preload_media() {
        const connection = navigator.connection || {};
        if (connection.saveData || /(^|-)2g$/.test(connection.effectiveType || ''))
            return;
        const idle = window.requestIdleCallback || (fn => setTimeout(fn, 400));
        const queue = Array.from(document.querySelectorAll('.modal img[data-lazy-src]'));
        // after the pictures, the first video: its player (scripts and styles) goes to the cache, which all the others share
        const first_player = document.querySelector('.modal iframe[data-lazy-src]');
        const next = () => {
            const elem = queue.shift();
            if (elem)
                idle(() => lazy_load(elem).then(next));
            else if (first_player)
                idle(() => lazy_load(first_player));
        };
        setTimeout(next, 1500);
        const player_of = card => {
            const button = card.querySelector('.project-more'),
                  modal = button && document.querySelector(button.getAttribute('data-bs-target'));
            return modal && modal.querySelector('iframe[data-lazy-src]');
        };
        let hover_timer = 0;
        document.querySelectorAll('#portfolio .grid-box').forEach(card => {
            const warm = () => {
                clearTimeout(hover_timer);
                hover_timer = setTimeout(() => { const frame = player_of(card); if (frame) lazy_load(frame); }, 150);
            };
            ['pointerenter', 'focusin', 'touchstart'].forEach(type => card.addEventListener(type, warm, { passive: true }));
            card.addEventListener('pointerleave', () => clearTimeout(hover_timer));
        });
        // and the connection to YouTube, which is the slow part of the first one
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.href = 'https://www.youtube-nocookie.com';
        document.head.appendChild(link);
    })();
    function has_parent_with_tag(elem, tag) {
        if (elem == null)
            return false;
        if (elem.tagName != undefined && elem.tagName.toUpperCase() == tag.toUpperCase())
            return true;
        return has_parent_with_tag(elem.parentNode, tag);
    }
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('show.bs.modal', () => {
            if (has_parent_with_tag(modal, 'body'))
                document.body.after(modal);
            modal.querySelectorAll('[data-lazy-src]').forEach(elem => {
                if (elem.tagName !== 'IFRAME')    // the videos wait for the window to be in place (below): they make it lag
                    lazy_load(elem);
            });
        });
        modal.addEventListener('shown.bs.modal', () => {
            const content = modal.querySelector('.modal-content');
            setTimeout(() => {          // after the other handlers have started the opening animation
                Promise.allSettled(content.getAnimations().map(a => a.finished)).then(() => {
                    if (modal.classList.contains('show'))
                        modal.querySelectorAll('iframe[data-lazy-src]').forEach(elem => lazy_load(elem));
                });
            });
        });
        // Stop iframe video on modal hide
        modal.addEventListener('hide.bs.modal', () => {
            modal.querySelectorAll('iframe').forEach(iframe => {
                iframe.contentWindow.postMessage('{"event":"command","func":"pauseVideo","args":""}', '*');
                // iframe.contentWindow.postMessage('{"event":"command","func":"stopVideo","args":""}', '*');
            });
        });
    });

    // Run animations and reveal email on print
    function prepare_print() {
        // Change isotope item height
        document.querySelectorAll('.grid-box').forEach(box => box.classList.add('grid-box-print'));
        setActiveFilter();
        reveal_email(false);
        animate_on_scroll(true);
        setTimeout(() => {
            if (hash_url !== 'print')
                document.querySelectorAll('.grid-box').forEach(box => box.classList.remove('grid-box-print'));
            setActiveFilter();
        }, 1000);
    }
    const pdf_modal = document.getElementById('pdf-modal');
    if (pdf_modal)
        pdf_modal.addEventListener('show.bs.modal', () => {
            // Update PDF download link according to current language
            pdf_modal.querySelector('a').href = `/CV_Jorge_Bruned_${curr_lang().toUpperCase()}.pdf`;
        });
    window.onbeforeprint = () => {
        prepare_print();
        // Go to #print and force reload
        if (window.location.hash !== '#print') {
            if (pdf_modal != null)
                bootstrap.Modal.getOrCreateInstance(pdf_modal).show();
            // Legacy way of printing (only worked well in Chrome)
            /*alert(translations[lang]['print_alert']);
            // Open the PDF in a new tab
            const link = document.createElement('a');
            link.href = `/CV_Jorge_Bruned_${lang.toUpperCase()}.pdf`;
            // link.download = 'CV_Jorge_Bruned.pdf';
            link.target = '_blank';
            link.click();
            // Reload the current page to dismiss the print dialog
            // window.location.hash = 'print';
            window.location.reload();*/
        }
    };

    // Open project modal or apply print styles if needed
    const map_hash_url = {
        'proyecto-tienda-online': 'app-fb',
        'proyecto-red-lan': 'lan',
        'proyecto-traffic-signals': 'signal-detector'
    };
    if (hash_url === 'print') {
        document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" type="text/css" href="/assets/print.css">');
        prepare_print();
        /*setTimeout(() => {
            alert("For best results, use Chrome and set the scale to 70%, disable headers and footers, "
                + "and enable background graphics in the print dialog.");
            window.print();
        }, 1000);*/
    } else {
        const modal = document.getElementById('portfolio-details-' + idify(map_hash_url[hash_url] || hash_url));
        if (modal != null)
            project_windows.open_from_url(modal);
    }

    // Initialize tooltips
    [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]')).map(function (tooltipTriggerEl) {
        return new bootstrap.Tooltip(tooltipTriggerEl, tooltip_options)
    });

    // Lazy load images
    function hasParentWithClass(node, classname) {
        if (node == null)
            return false;
        if (node.classList && node.classList.contains(classname))
            return true;
        return hasParentWithClass(node.parentNode, classname);
    }
    document.querySelectorAll('[data-lazy-src]').forEach(elem => {
        if (!hasParentWithClass(elem, 'modal')) {
            lazy_load(elem);
        }
    });

    // Put the images of .post-content inside a link to the file (a click opens the viewer, see IMAGE VIEWER)
    document.querySelectorAll('.post-content img').forEach(elem => {
        // Check if the image is already inside a link
        if (elem.parentNode.tagName.toUpperCase() === 'A')
            return;
        // Put image inside a link
        const a = document.createElement('a');
        a.classList.add('media-container');
        a.href = elem.src;
        a.target = '_blank';
        a.appendChild(elem.cloneNode(true));
        // Replace image with link
        elem.parentNode.replaceChild(a, elem);
    });

    // Put iframes inside a div with class .iframe-container inside a .media-container
    document.querySelectorAll('.post-content iframe').forEach(elem => {
        // Put iframe inside the necessary divs
        const div = document.createElement('div');
        div.classList.add('iframe-container');
        const div2 = document.createElement('div');
        div2.classList.add('media-container');
        div.appendChild(elem.cloneNode(true));
        div2.appendChild(div);
        // Replace iframe with div
        elem.parentNode.replaceChild(div2, elem);
    });
});

/**
 * CARDS: what the about card, the timeline cards, the portfolio and blog post cards, the skills container and the
 * blog's top card have in common. They all get an orange spotlight under the pointer and, all but the skills
 * container (too big for it), are pulled a little towards the pointer. The CSS does the drawing (see "Cards" in
 * style.css): these functions only set the variables it reads.
 * On a touch screen the spotlight follows the finger while it is on the card, also while it scrolls the page (touch
 * events go on during a scroll, pointer events are cancelled by it), and ends when it lets go. The pull is only for
 * the mouse.
 */
/** Distance to the middle of a card -> [-1, 1], a bit flatter near the middle */
const shape = (v, range) => {
    const c = Math.max(-1, Math.min(1, v / range));
    return Math.sign(c) * Math.pow(Math.abs(c), 0.85);
};

/** A pull (each of x and y in [-1, 1]) as the value of the CSS "translate" property, for max = [x, y] in px */
const offset = (p, max) => p[0] === 0 && p[1] === 0 ? 'none'
    : `${(p[0] * max[0]).toFixed(2)}px ${(p[1] * max[1]).toFixed(2)}px`;

/**
 * Calls move({clientX, clientY}) while the mouse moves over the card (or a finger is on it, if touch), and leave()
 * when it goes. The finger has its own events because a scroll cancels the pointer events of a touch
 */
function on_pointer(card, move, leave, { touch = true } = {}) {
    const mouse = fn => e => { if (e.pointerType !== 'touch') fn(e); };
    card.addEventListener('pointermove', mouse(move));
    card.addEventListener('pointerleave', mouse(leave));
    if (!touch)
        return;
    ['touchstart', 'touchmove'].forEach(type => card.addEventListener(type, e => move(e.touches[0]), { passive: true }));
    ['touchend', 'touchcancel'].forEach(type => card.addEventListener(type, leave, { passive: true }));
}

/**
 * Pressing a card: while it is held it dips and a soft wash of colour comes out of the point; when it is released it
 * springs back and the wash spreads and fades. If it turns into something else (a scroll, a drag, selecting text) the
 * wash fades where it is, at once. `wash: false`: only the dip (the cards that are a picture).
 */
const PRESS = { dip: 0.99, down: 120, up: 450, held: 0.5, grow: 500, spread: 800,
                slop: 8,            // px that the pointer can move in a click
                touch_wait: 70 };   // ms that a finger has to stay, so that the cards do not react to a scroll
function press_effect(card, { wash = true } = {}) {
    const ends = ['pointermove', 'pointerup', 'pointercancel'];
    card.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0)
            return;
        let release = null;
        const press = () => { release = press_and_wash(card, e, wash); },
              wait = e.pointerType === 'touch' ? setTimeout(press, PRESS.touch_wait) : press();
        const end = up => {
            if (up.pointerId !== e.pointerId)
                return;
            const dragged = Math.hypot(up.clientX - e.clientX, up.clientY - e.clientY) > PRESS.slop;
            if (up.type === 'pointermove' && !dragged)
                return;
            ends.forEach(type => window.removeEventListener(type, end, true));
            clearTimeout(wait);
            const clicked = up.type === 'pointerup' && !dragged;
            if (clicked && !release)   // a quick tap
                press();
            if (release)
                release(clicked);
        };
        ends.forEach(type => window.addEventListener(type, end, true));
    });
}
/** The part of holding it. Returns the function that ends it (true: with a click) */
function press_and_wash(card, e, wash) {
    const r = card.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top,
          size = Math.min(2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)), 320),   // up to the farthest corner
          arrow = card.querySelector('.arrow');
    // The triangle of the timeline cards is outside of the card: it gets its own piece of the same wash
    const waves = (wash ? [card, arrow] : []).filter(box => box && box.offsetWidth).map(box => {
        const layer = document.createElement('span'), wave = document.createElement('span');
        layer.className = 'wash-layer';
        wave.className = 'wash';
        layer.appendChild(wave);
        box.appendChild(layer);
        const at = layer.getBoundingClientRect();
        wave.style.cssText = `left: ${e.clientX - at.left}px; top: ${e.clientY - at.top}px; width: ${size}px; height: ${size}px`;
        return wave;
    });
    const easing = 'cubic-bezier(0.15, 0.55, 0.3, 1)', fill = 'forwards',
          dip = card.animate([{ scale: 1 }, { scale: PRESS.dip }], { duration: PRESS.down, easing: 'ease-out', fill });
    waves.forEach(wave => wave.animate([{ scale: 0 }, { scale: PRESS.held }], { duration: PRESS.grow, easing, fill }));
    return clicked => {
        card.animate([{ scale: getComputedStyle(card).scale }, { scale: 1 }], { duration: PRESS.up, easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)' });
        dip.cancel();
        waves.forEach(wave => {
            const now = getComputedStyle(wave).scale;
            wave.animate([{ scale: now, opacity: 1 }, { scale: clicked ? 1 : now, opacity: 0 }], { duration: clicked ? PRESS.spread : PRESS.up, easing, fill })
                .onfinish = () => wave.parentElement.remove();
        });
    };
}

/** Tells the CSS where the pointer is in the card (--mx, --my) and whether it is over it (--spot) */
/** `also(e)` is called with every move; `pulse` is the click animation, only for the cards that have little else going on */
function spotlight(card, { also = null, pulse = true } = {}) {
    if (pulse && motion_ok)
        press_effect(card);
    on_pointer(card, e => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        // painted inside the border, which the timeline cards have at the top
        card.style.setProperty('--my', (e.clientY - r.top - parseFloat(getComputedStyle(card).borderTopWidth)) + 'px');
        card.style.setProperty('--spot', '1');
        if (also)
            also(e);
    }, () => card.style.setProperty('--spot', '0'));
}

/** Moves a pair of numbers towards a target, a fraction of the remaining distance per frame, calling draw(value) on each */
function chaser(draw, ease = 0.11) {
    let target = [0, 0], value = [0, 0], frame = 0, last = 0;
    const step = now => {
        // The fraction is for a frame of 1/60 s: on slower (or faster) screens it takes the same time, with other steps
        const part = 1 - Math.pow(1 - ease, Math.min(Math.max(now - last, 1), 100) / (1000 / 60));
        last = now;
        value = value.map((v, i) => v + (target[i] - v) * part);
        const settled = value.every((v, i) => Math.abs(target[i] - v) < 0.003);
        if (settled)
            value = target.slice();
        draw(value);
        frame = settled ? 0 : requestAnimationFrame(step);
    };
    return {
        get value() { return value; },
        to(t) {
            target = t;
            if (!frame) {
                last = performance.now();
                frame = requestAnimationFrame(step);
            }
        }
    };
}

/**
 * Pulls a card towards the pointer while it is over it, and lets it go when it leaves. max = [x, y] is the furthest
 * it moves, in px; draw(p) gets the pull, each of x and y in [-1, 1]. Returns the chaser (its value is the pull now)
 * and release(), to let the card go without waiting for the pointer to leave.
 */
function pull_towards_pointer(card, max, draw) {
    const pull = chaser(draw), release = () => pull.to([0, 0]);
    on_pointer(card, e => {
        // Measure the card where it would be without the pull, or it would chase the pointer it reacts to
        const r = card.getBoundingClientRect(), p = pull.value,
              cx = r.left + r.width / 2 - p[0] * max[0], cy = r.top + r.height / 2 - p[1] * max[1];
        pull.to([shape(e.clientX - cx, r.width / 2), shape(e.clientY - cy, r.height / 2)]);
    }, release, { touch: false });
    return { pull, release };
}

/**
 * ABOUT CARD: the photo moves a bit more than the card, for a parallax effect. The eyes follow the pointer too, but
 * only once they are switched on: double-click the photo (and again to switch them off).
 */
(function init_about_card() {
    const about = document.getElementById('about'),
          card = about && about.querySelector('.section-box'),
          fit = card && card.querySelector('.about-photo-fit'),
          eyes = card && card.querySelector('.about-eyes');
    if (!card)
        return;
    // Like the drag on a computer, a long press on the photo (which opens the image menu on Android) does nothing
    card.querySelector('.about-photo')?.addEventListener('contextmenu', e => { if (e.pointerType === 'touch') e.preventDefault(); });
    spotlight(card, { pulse: false });   // the card already has the pull and the photo's parallax
    if (!fit || !motion_ok)
        return;
    const CARD_PULL = [7, 5],      // max pull of the card towards the pointer (x, y), in px
          PHOTO_PARALLAX = [6, 4], // the photo: extra movement on top of the card's
          POWER = 5.5,             // eyes: max iris travel, in pixels of the original photo
          IRIS_BOX = [84, 42];     // size of the eye layers in the original photo
    const { pull } = pull_towards_pointer(card, CARD_PULL, p => {
        card.style.setProperty('--card-t', offset(p, CARD_PULL));
        fit.style.setProperty('--photo-t', offset(p, PHOTO_PARALLAX));
        fit.style.setProperty('--photo-x', (p[0] * PHOTO_PARALLAX[0]).toFixed(2) + 'px');
    });
    if (!eyes || !hover_pointer)
        return;   // the eyes need a mouse (double-click, and a pointer that moves without pressing)
    about.classList.add('eyes-on');
    // Both irises always get the same offset, so the gaze never crosses.
    // Looking up is kept tiny and looking down generous: it reads as natural.
    const gaze = chaser(g => {
        const gx = g[0] * POWER, gy = g[1] * POWER * (g[1] > 0 ? 0.8 : 0.2);
        eyes.style.setProperty('--ix', (gx / IRIS_BOX[0] * 100).toFixed(2) + '%');
        eyes.style.setProperty('--iy', (gy / IRIS_BOX[1] * 100).toFixed(2) + '%');
    }, 0.16);
    // Where the eyes look for a pointer at (x, y), measuring the photo where it would be without the movement we add
    const aim = (x, y) => {
        const f = fit.getBoundingClientRect(), p = pull.value,
              offX = p[0] * (CARD_PULL[0] + PHOTO_PARALLAX[0]), offY = p[1] * (CARD_PULL[1] + PHOTO_PARALLAX[1]),
              k = f.width / 480;  // the ranges below were tuned with the photo 480px wide
        return [
            shape(x - (f.left - offX + f.width * 0.503), 380 * k),
            shape(y - (f.top - offY + f.height * 0.30), 220 * k)
        ];
    };
    let tracking = false;
    card.addEventListener('pointermove', e => { if (tracking) gaze.to(aim(e.clientX, e.clientY)); });
    card.addEventListener('pointerleave', () => gaze.to([0, 0]));
    // Off sends the eyes back to looking at the camera, smoothly
    (fit.querySelector('img') || fit).addEventListener('dblclick', e => {
        tracking = !tracking;
        gaze.to(tracking ? aim(e.clientX, e.clientY) : [0, 0]);
    });
})();

/** TIMELINE CARDS (education, experience): weaker than the about card's */
(function init_timeline_cards() {
    const PULL = [4, 3],      // max pull towards the pointer (x, y), in px
          DATE_PARALLAX = 0;  // the date tab: extra movement on top of the card's, sideways only, in px (0 = off)
    document.querySelectorAll('.timeline-box-inner').forEach(card => {
        // The triangle that joins the card to the timeline sits outside the card, so it gets the pointer
        // relative to itself (its own --mx, --my), for its own spotlight
        const arrow = card.querySelector('.arrow'), onLeft = !!card.closest('.timeline-box-left');
        const follow = e => {
            if (!arrow)
                return;
            const a = arrow.getBoundingClientRect();
            arrow.style.setProperty('--mx', (e.clientX - a.left - (onLeft ? 0 : 2)) + 'px');
            arrow.style.setProperty('--my', (e.clientY - a.top) + 'px');
        };
        spotlight(card, { also: follow });
        if (motion_ok)
            pull_towards_pointer(card, PULL, p => {
                card.style.setProperty('--card-t', offset(p, PULL));
                card.style.setProperty('--date-t', offset(p, [DATE_PARALLAX, 0]));
            });
    });
})();

/**
 * PORTFOLIO CARDS (and the post cards of the blog, which are the same markup): pulled like the timeline cards.
 * Isotope positions the .grid-item with transform when it filters and reorders, so the pull goes on the .grid-box
 * inside it, with the individual "translate" property. When a filter is clicked every card is released at once:
 * the layout moves under a pointer that has not moved, and no card must keep a pull that is no longer its.
 */
(function init_portfolio_cards() {
    if (!motion_ok)
        return;
    const PULL = [4, 3],   // max pull towards the pointer (x, y), in px
          releases = [];
    document.querySelectorAll('#portfolio .grid-box, #blog .grid-box').forEach(card => {
        const { release } = pull_towards_pointer(card, PULL, p => card.style.setProperty('--card-t', offset(p, PULL)));
        releases.push(release);
        press_effect(card, { wash: false });
    });
    document.querySelectorAll('.portfolio-filter').forEach(btn => btn.addEventListener('click', () => releases.forEach(r => r())));
})();

/** PORTFOLIO CARDS: the whole card opens the project, not only its text link (which stays the keyboard way in) */
(function init_portfolio_click() {
    document.querySelectorAll('#portfolio .grid-box').forEach(card => card.addEventListener('click', e => {
        if (!e.target.closest('button'))
            card.querySelector('.project-more').click();
    }));
})();

/** SKILLS CONTAINER: only the spotlight, it is too big to be pulled */
(function init_skills_card() {
    const card = document.querySelector('#skills .section-box');
    if (card)
        spotlight(card, { pulse: false });
})();

/** BLOG TOP CARD: only the spotlight, it is a header and it stays where it is */
(function init_blog_card() {
    const card = document.querySelector('#blog > .section-box');
    if (!card)
        return;
    // the category picker comes out of the bottom edge of the card: the spotlight goes on there (see style.css)
    const picker = card.querySelector('.filter-inner');
    spotlight(card, { pulse: false, also: picker && (e => {
        picker.style.setProperty('--tab-x', (e.clientX - picker.getBoundingClientRect().left) + 'px');
        picker.style.setProperty('--tab-y', (e.clientY - card.getBoundingClientRect().bottom) + 'px');
    }) });
})();

// The numbers count up and the icons of the certifications are drawn (a little faster) once they are on screen
const COUNT = { delay: 220, duration: 2200 }, DRAW = { delay: 220, duration: 1700 };

/** Runs `start` once, when most of an element is on screen */
function when_on_screen(elem, start) {
    new IntersectionObserver((entries, observer) => {
        if (!entries.some(e => e.isIntersecting))
            return;
        observer.disconnect();
        start();
    }, { threshold: 0.6 }).observe(elem);
}

/**
 * CERTIFICATIONS: when the block is mostly on screen its icons are drawn, all at the same time, stroke by stroke in the
 * order of the SVG (each stroke is one element; it takes half of the time and the starts are spread over the other half).
 */
(function init_cert_icons() {
    const list = document.querySelector('#certificaciones ul');
    if (!list || !motion_ok || !window.IntersectionObserver || !Element.prototype.animate)
        return;
    const strokes = Array.from(list.querySelectorAll('.cert-icon')).flatMap(icon => Array.from(icon.children).map((stroke, i, all) => {
        stroke.setAttribute('pathLength', 1);
        // the gap is longer than the stroke, and the offset a bit too, so that no round end shows before it starts
        const drawing = stroke.animate([
            { strokeDasharray: '1 2', strokeDashoffset: 1.01 },
            { strokeDasharray: '1 2', strokeDashoffset: 0 }
        ], {
            delay: DRAW.delay + DRAW.duration / 2 * i / Math.max(1, all.length - 1),
            duration: DRAW.duration / 2,
            easing: 'ease-in-out',
            fill: 'backwards'
        });
        drawing.pause();
        return drawing;
    }));
    when_on_screen(list, () => strokes.forEach(drawing => drawing.play()));
})();

/**
 * NUMBERS ("In numbers"): when the block is mostly on screen the columns fade up and each number counts from 0 like
 * an odometer, all at the same time. Every digit is a column of 0-9 and the number runs through every value (the last
 * digit through 0, 1, 2..., the others roll over as the ones to their right wrap from 9 to 0, and the decimals
 * through every tenth). The value and the suffix (M+, +) are read from the text in the HTML, which is also what
 * shows without script or with reduced motion.
 */
(function init_numbers() {
    const box = document.getElementById('numeros'), list = box && box.querySelector('ul');
    if (!list || !motion_ok || !window.IntersectionObserver)
        return;
    const ease = t => 1 - Math.pow(1 - t, 5);   // fast at the start, landing softly
    const items = Array.from(list.children);
    const counters = items.map(li => {
        const el = li.querySelector('.num'), text = el.textContent.trim(), m = /^(\d+)(?:\.(\d+))?(.*)$/.exec(text);
        if (!m)
            return null;
        const decimals = m[2] ? m[2].length : 0, digits = m[1] + (m[2] || ''), target = parseInt(digits, 10);
        el.textContent = '';
        const roll = document.createElement('span'), columns = [];
        roll.className = 'roll';
        for (let k = digits.length - 1; k >= 0; k--) {
            const hold = document.createElement('span'), col = document.createElement('span');
            hold.className = 'hold';
            col.className = 'col';
            for (let d = 0; d <= 10; d++)     // a second 0 at the end, for the roll from 9 to 0
                col.appendChild(Object.assign(document.createElement('span'), { textContent: d % 10 }));
            hold.appendChild(col);
            roll.appendChild(hold);
            columns[k] = { hold, col };
            if (decimals && k === decimals)
                roll.appendChild(Object.assign(document.createElement('span'), { className: 'fix', textContent: '.' }));
        }
        if (m[3])
            roll.appendChild(Object.assign(document.createElement('span'), { className: 'fix', textContent: m[3] }));
        el.appendChild(roll);
        roll.setAttribute('aria-hidden', 'true');      // what a screen reader gets is the number itself
        el.appendChild(Object.assign(document.createElement('span'), { className: 'visually-hidden', textContent: text }));
        const draw = value => columns.forEach((c, k) => {
            const p = Math.pow(10, k),
                  pos = k === 0 ? value % 10 : (Math.floor(value / p) % 10) + Math.max(0, ((value % p) / p - 0.9) / 0.1);
            c.col.style.transform = `translateY(${-pos}em)`;
            // no leading zeros: a new leading digit fades in as it rolls in
            c.hold.style.opacity = k > decimals ? Math.max(0, Math.min(1, (value / p - 0.9) / 0.1)) : 1;
        });
        draw(0);
        return { draw, target };
    });
    box.classList.add('fx');
    when_on_screen(list, () => {
        items.forEach((li, i) => {
            li.classList.add('on');
            const c = counters[i];
            if (!c)
                return;
            const t0 = performance.now() + COUNT.delay;
            const step = now => {
                const t = Math.max(0, Math.min(1, (now - t0) / COUNT.duration));
                c.draw(c.target * ease(t));
                if (t < 1)
                    requestAnimationFrame(step);
                else
                    c.draw(c.target);
            };
            requestAnimationFrame(step);
        });
    });
})();

/**
 * PROJECT WINDOWS: while there is more text to scroll, the bottom of it fades (the .more class, see "The windows" in
 * style.css), which also tells that what is under it, such as the technologies, is still to be seen.
 */
(function init_modal_fade() {
    document.querySelectorAll('.modal-dialog-scrollable .modal-body').forEach(body => {
        const update = () => body.classList.toggle('more', body.scrollTop + body.clientHeight < body.scrollHeight - 2);
        body.addEventListener('scroll', update, { passive: true });
        body.closest('.modal').addEventListener('shown.bs.modal', update);
        window.addEventListener('resize', update);
    });
})();

/**
 * PROJECT WINDOWS (the modals of the portfolio):
 * - The open project is in the URL (#project_id): its link can be copied, and the back button closes it instead of
 *   leaving the page. Opening adds a history entry; closing with the button or by clicking outside goes back to it.
 * - The markup has no Bootstrap "fade", so they open and close at once and are animated here: the window grows from
 *   the card or the timeline button that was clicked (a clip of its size, moved onto it, that opens up to the whole
 *   window) and shrinks back into it, with the backdrop fading along. Opened from a link it just fades in.
 * - The page behind does not scroll while a window is open, and closing always ends on something that can be seen: the
 *   button of the timeline, or the card of the project, which is brought into view if it is not (see reveal()).
 * - Previous and next project, in the order of the current filter: in the footer on phones (the window is full screen
 *   there) and, on desktop, one pair next to the windows at a fixed height that is inside every one of them. Not when
 *   it was opened from the timeline (the .from-timeline class): that button is about one project.
 */
const project_windows = (function init_project_windows() {
    const MOVE = 520, MOVE_EASE = 'cubic-bezier(0.55, 0, 0.2, 1)',   // slow at both ends: it is also played backwards
          FADE = 220,
          NAV_SLIDE = 28,          // how far the content comes in from the side when going to another project
          SIDE_W = 44, GAP = 14,   // desktop chevrons: width, and distance to the window
          SIDE_Y_MAX = 340,        // their top: 40% of the viewport, but inside the shortest window (about 620px, top-aligned)
          projects = Array.from(document.querySelectorAll('.modal[id^="portfolio-details-"]')),
          project_of = modal => modal.id.replace('portfolio-details-', ''),
          open_project = () => document.querySelector('.modal[id^="portfolio-details-"].show'),
          content_of = modal => modal.querySelector('.modal-content'),
          card_of = modal => document.querySelector(`.project-more[data-bs-target="#${modal.id}"]`).closest('.grid-box'),
          on_screen = card => { const r = card.getBoundingClientRect(); return r.height > 0 && r.bottom > 0 && r.top < innerHeight; };
    const from_timeline = modal => modal.classList.contains('from-timeline');
    let origin = null,               // the card or the timeline button that was clicked to open the window
        opened_from = null,          // the same, while that window is open: it goes back there
        opening_from_url = false,    // the page was loaded with the project in the hash: that entry is already there
        closing_from_history = false,
        navigating = false,          // going to the previous or next project: the entry is replaced, not added
        nav_dir = 1,
        last_pointer = false,        // the last input was a mouse or touch press, not a key
        opened_by_pointer = false,   // the window was opened with the mouse or a touch, not with the keyboard
        closing = false,             // our closing animation is running
        closing_done = false;        // ... and has finished: now Bootstrap can hide the window

    /**
     * The page behind keeps its place: the wheel, a finger and the keys only move what can scroll inside the window.
     * (Without overflow: hidden, which takes the scroll bar away and moves the page sideways.) The listeners are only
     * there while a window is open: the ones that can cancel a scroll make every scroll of the page wait for them.
     */
    const KEYS = { ArrowUp: -0.1, ArrowDown: 0.1, PageUp: -0.9, PageDown: 0.9, ' ': 0.9, Home: -1e4, End: 1e4 };   // in heights of the text
    let page_y = 0, touch_y = 0;
    function can_scroll(target, dy) {
        for (let el = target.closest('.modal') && target; el && !el.matches('.modal'); el = el.parentElement)
            if (/auto|scroll/.test(getComputedStyle(el).overflowY)
                    && (dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1))
                return true;
        return false;
    }
    function keep_page(e, dy) {
        if (dy && e.cancelable && !can_scroll(e.target, dy))
            e.preventDefault();
    }
    function scroll_page(y) {
        window.scrollTo({ top: y, behavior: 'instant' });
        page_y = window.scrollY;
    }
    const lock_listeners = {
        wheel: e => e.ctrlKey || keep_page(e, e.deltaY),            // (ctrl: zoom)
        touchstart: e => touch_y = e.touches[0].clientY,
        touchmove: e => e.touches.length > 1 || keep_page(e, touch_y - e.touches[0].clientY),
        keydown: e => {
            const modal = open_project();
            if (!modal || !(e.key in KEYS) || e.altKey || e.ctrlKey || e.metaKey || (e.key === ' ' && e.target.closest('button, a')))
                return;
            e.preventDefault();
            const body = modal.querySelector('.modal-body'), dir = e.key === ' ' && e.shiftKey ? -1 : 1;
            body.scrollBy({ top: dir * KEYS[e.key] * body.clientHeight, behavior: motion_ok ? 'smooth' : 'auto' });
        },
        // whatever else moves it (dragging its scroll bar, a video that passes the wheel on)
        scroll: () => Math.abs(window.scrollY - page_y) > 1 && scroll_page(page_y),
        resize: () => page_y = window.scrollY
    };
    function lock_page(on) {
        page_y = window.scrollY;
        Object.keys(lock_listeners).forEach(type =>
            window[on ? 'addEventListener' : 'removeEventListener'](type, lock_listeners[type], { passive: false }));
    }
    // Bootstrap gives the focus back to the button that opened the window: that must not scroll either
    document.querySelectorAll('.project-more, .project-link').forEach(btn =>
        btn.focus = () => HTMLElement.prototype.focus.call(btn, { preventScroll: true }));

    /** Scrolls the page, only as much as needed, so that the card of a project is whole on screen */
    function reveal(modal) {
        const r = card_of(modal).getBoundingClientRect(), navbar = document.querySelector('.navbar'), MARGIN = 16,
              top = (navbar ? navbar.getBoundingClientRect().bottom : 0) + MARGIN, bottom = window.innerHeight - MARGIN;
        if (!r.height)      // the current filter hides it
            return;
        const move = r.top < top ? r.top - top : r.bottom > bottom ? Math.min(r.bottom - bottom, r.top - top) : 0;
        if (move)
            scroll_page(window.scrollY + move);
    }

    // In the capture phase of the window: Bootstrap opens the window in the capture phase of the document
    window.addEventListener('click', e => {
        const btn = e.target.closest && e.target.closest('.project-more, .project-link');
        if (btn) {
            origin = btn.closest('.grid-box') || btn;
            opened_by_pointer = last_pointer;
        }
    }, true);
    // The card forwards its clicks to the button with a script, so the click itself does not tell how it started
    window.addEventListener('pointerdown', () => last_pointer = true, true);
    window.addEventListener('keydown', () => last_pointer = false, true);

    /**
     * Frames of the window: it starts as its picture covering the card (same size and place, so when both show the
     * same picture they match), and grows from the centre of that picture to the whole window. The window is
     * clipped to the card's shape and scaled down around the picture's centre; the rest of it is revealed as it grows.
     */
    function window_frames(content, card) {
        const m = content.getBoundingClientRect(), c = card.getBoundingClientRect(),
              media = content.querySelector('.media-container'),
              pic = media.querySelector('img') || media,
              mr = media.getBoundingClientRect(), pr = pic.getBoundingClientRect(),
              loaded = pr.width > 0 && pr.height > 0,        // a picture still on its way has no size: its frame is used
              w = loaded ? Math.min(pr.width, mr.width) : mr.width, h = loaded ? Math.min(pr.height, mr.height) : mr.height,   // what is visible of it
              k = Math.max(c.width / w, c.height / h),                               // it covers the card, like the card's own picture
              cx = mr.left + mr.width / 2, cy = mr.top + mr.height / 2,
              ox = cx - m.left, oy = cy - m.top,                                      // the centre, inside the window
              half_w = c.width / k / 2, half_h = c.height / k / 2,
              radius = Math.min(parseFloat(getComputedStyle(card).borderTopLeftRadius) / k, half_w, half_h),   // (a pill says 999px)
              transformOrigin = `${ox}px ${oy}px`;
        return [
            { clipPath: `inset(${oy - half_h}px ${m.width - ox - half_w}px ${m.height - oy - half_h}px ${ox - half_w}px round ${radius}px)`,
              transform: `translate(${c.left + c.width / 2 - cx}px, ${c.top + c.height / 2 - cy}px) scale(${k})`,
              transformOrigin, opacity: 0 },
            { opacity: 1, offset: card.matches('.project-link') ? 0.3 : 0.12 },   // a button does not look like the picture: slower
            { clipPath: `inset(0px round ${getComputedStyle(content).borderTopLeftRadius})`, transform: 'none',
              transformOrigin, opacity: 1 }
        ];
    }

    /** Previous (-1) and next (1) project: the ids of their windows */
    function neighbours(modal) {
        const iso = Isotope.data('#portfolio .grid'),
              items = iso ? iso.filteredItems.map(item => item.element) : Array.from(document.querySelectorAll('#portfolio .grid-item'));
        let ids = items.map(el => el.querySelector('.project-more').dataset.bsTarget.slice(1));
        if (!ids.includes(modal.id))    // opened from a link, with another filter on
            ids = projects.map(m => m.id);
        const i = ids.indexOf(modal.id);
        return { '-1': ids[i - 1], '1': ids[i + 1] };
    }
    function go_to(from, id, dir) {
        navigating = true;
        nav_dir = dir;
        bootstrap.Modal.getOrCreateInstance(from).hide();
        bootstrap.Modal.getOrCreateInstance(document.getElementById(id)).show();
        navigating = false;
    }
    function step(modal, dir) {
        const id = neighbours(modal)[dir];
        if (id && !closing && !from_timeline(modal))
            go_to(modal, id, dir);
    }
    function nav_button(className, dir, icon, from) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = className;
        btn.dataset.dir = dir;
        btn.innerHTML = icon;
        btn.addEventListener('click', () => step(from(), dir));
        return btn;
    }
    const svg = (w, h, stroke, path) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" ` +
          `stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

    // Footer: the chevrons at both ends and the action, if there is one, in the middle (without it the footer
    // is only shown on phones, see "Project windows" in style.css)
    projects.forEach(modal => {
        let footer = modal.querySelector('.modal-footer');
        if (!footer) {
            footer = document.createElement('div');
            footer.className = 'modal-footer nav-only';
            content_of(modal).appendChild(footer);
        }
        footer.classList.add('project-footer');
        footer.prepend(nav_button('project-nav project-nav-foot', -1, svg(20, 20, 2, 'M12.5 4 6.5 10l6 6'), () => modal));
        footer.append(nav_button('project-nav project-nav-foot', 1, svg(20, 20, 2, 'M7.5 4l6 6-6 6'), () => modal));
    });
    // Desktop: one pair for all the windows. They are next to the windows, which Bootstrap moves out of the body:
    // inside it they would be under them
    const side_nav = [
        nav_button('project-nav-side', -1, svg(18, 36, 1.5, 'M13 4 5 18l8 14'), open_project),
        nav_button('project-nav-side', 1, svg(18, 36, 1.5, 'M5 4l8 14-8 14'), open_project)
    ];
    side_nav.forEach(btn => document.documentElement.appendChild(btn));
    const place_side = () => {
        const modal = open_project();
        if (!modal)
            return;
        const content = content_of(modal), dialog = modal.querySelector('.modal-dialog').getBoundingClientRect(),
              left = dialog.left + content.offsetLeft, right = left + content.offsetWidth;
        side_nav.forEach(btn => {
            btn.style.top = Math.min(innerHeight * 0.4, SIDE_Y_MAX) + 'px';
            btn.style.left = (btn.dataset.dir < 0 ? left - GAP - SIDE_W : right + GAP) + 'px';
        });
    };
    const show_side = on => side_nav.forEach(btn => btn.classList.toggle('on', on && !from_timeline(open_project())));
    window.addEventListener('resize', place_side);
    window.addEventListener('keydown', e => {
        const modal = open_project();
        if (modal && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
            e.preventDefault();
            step(modal, e.key === 'ArrowLeft' ? -1 : 1);
        }
    });

    const on_projects = (event, handler) => projects.forEach(modal => modal.addEventListener(event, handler));
    on_projects('show.bs.modal', function() {
        this.classList.toggle('from-timeline', !navigating && !!origin && origin.matches('.project-link'));
        if (!navigating)
            lock_page(true);
        const project = project_of(this), hash = '#' + project;
        if (window.location.hash !== hash) {
            // "added": the window has its own history entry, so closing goes back (a direct link has none to go back to)
            if (opening_from_url || navigating)
                history.replaceState({ project, added: !!history.state && !!history.state.added }, '', hash);
            else {
                // closing goes back to the current entry: the browser must not scroll to where the page was then
                history.scrollRestoration = 'manual';
                history.pushState({ project, added: true }, '', hash);
                history.scrollRestoration = 'auto';
            }
        } else if (!history.state || !history.state.project)     // a direct link: so that coming back to this entry (from
            history.replaceState({ project, added: false }, '', hash);      // the image viewer) does not close the window
        const next = neighbours(this), strings = translations[curr_lang()];
        [...this.querySelectorAll('.project-nav'), ...side_nav].forEach(btn => {
            btn.disabled = !next[btn.dataset.dir];
            btn.setAttribute('aria-label', btn.dataset.dir < 0 ? strings.previous_project : strings.next_project);
        });
    });
    on_projects('shown.bs.modal', function() {
        const card = origin, content = content_of(this),
              from_card = !navigating && card && motion_ok && on_screen(card);
        opened_from = navigating ? null : origin;    // after going to another project, that one's card
        origin = null;
        if (!opened_from)
            reveal(this);
        place_side();               // before the animation moves the window
        if (navigating) {
            [...content.children].filter(el => !el.classList.contains('modal-footer')).forEach(el =>
                el.animate([{ opacity: 0, transform: `translateX(${nav_dir * NAV_SLIDE}px)` }, { opacity: 1, transform: 'none' }],
                           { duration: 300, easing: MOVE_EASE }));
        } else if (motion_ok) {
            const backdrop = document.querySelector('.modal-backdrop');
            if (backdrop) {
                backdrop.getAnimations().forEach(a => a.cancel());   // Bootstrap reuses the element: no leftovers
                backdrop.animate([{ opacity: 0 }, { opacity: 0.5 }], { duration: MOVE, easing: 'ease-in-out' });
            }
            const opening = from_card
                ? content.animate(window_frames(content, card), { duration: MOVE, easing: MOVE_EASE })
                : content.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE });
            // the chevrons appear when the window is in its place
            opening.finished.then(() => {
                if (this.classList.contains('show') && !closing)
                    show_side(true);
            }, () => {});
            return;
        }
        show_side(true);
    });
    on_projects('hide.bs.modal', function(e) {
        if (closing_done || navigating)
            return;
        if (closing) {
            e.preventDefault();
            return;
        }
        if (!from_timeline(this))
            reveal(this);
        if (!motion_ok)
            return;
        e.preventDefault();         // the window stays until its closing animation ends
        closing = true;
        show_side(false);
        const card = opened_from || card_of(this), content = content_of(this),
              to_card = on_screen(card), duration = to_card ? MOVE : FADE,
              backdrop = document.querySelector('.modal-backdrop'),
              fading = backdrop && backdrop.animate([{ opacity: 0.5 }, { opacity: 0 }], { duration, easing: 'ease-in-out', fill: 'forwards' });
        (to_card
            ? content.animate(window_frames(content, card), { duration, easing: MOVE_EASE, direction: 'reverse', fill: 'forwards' })
            : content.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' })
        ).onfinish = () => {
            closing_done = true;
            bootstrap.Modal.getOrCreateInstance(this).hide();
            closing_done = closing = false;
            if (fading)
                fading.cancel();    // Bootstrap reuses the backdrop element: it must not stay at opacity 0
        };
    });
    on_projects('hidden.bs.modal', function() {
        content_of(this).getAnimations().forEach(a => a.cancel());
        if (navigating)
            return;
        lock_page(!!open_project());    // (the back and forward buttons can open another one before this one is gone)
        if (!opened_by_pointer && !opened_from)     // Bootstrap only does it for the project that was opened first
            card_of(this).querySelector('.project-more').focus();
        // Bootstrap gives the focus back to the button that opened the window; after the mouse it would only
        // leave the card or the button looking hovered (a keyboard user keeps their place)
        if (opened_by_pointer)
            setTimeout(() => document.activeElement.closest('.grid-box, .project-link') && document.activeElement.blur());
        show_side(false);
        if (closing_from_history)
            closing_from_history = false;
        else if (history.state && history.state.added && history.state.project === project_of(this))
            history.back();
        else if (window.location.hash === '#' + project_of(this))
            history.replaceState(null, '', window.location.pathname + window.location.search);
    });
    window.addEventListener('popstate', () => {
        const id = history.state && history.state.project,
              open = open_project();
        if (!id)
            setTimeout(() => history.scrollRestoration = 'auto', 300);   // (once this step back is over)
        if (open && (!id || project_of(open) !== id)) {
            closing_from_history = true;
            bootstrap.Modal.getOrCreateInstance(open).hide();
        }
        const target = id && document.getElementById('portfolio-details-' + id);
        if (target && target !== open)
            bootstrap.Modal.getOrCreateInstance(target).show();
    });

    return {
        open_from_url(modal) {
            opening_from_url = true;
            opened_by_pointer = true;       // nobody was at a button: the focus does not go to one on closing
            bootstrap.Modal.getOrCreateInstance(modal).show();
            opening_from_url = false;
        }
    };
})();

/**
 * IMAGE VIEWER: the picture of a project window or of a post, full screen. It grows from its place on the page and goes
 * back there. Zoom: wheel, pinch, + and - keys. Drag to move it. Close: Esc, the button, a click
 * anywhere, a finger that pulls the whole picture down, or the back button (it has a history entry). The strip at the
 * top with the close button is never covered by the picture.
 * It is a <dialog> inside the project window if there is one open, because Bootstrap keeps the focus in there.
 */
(function init_image_viewer() {
    const TARGETS = '.modal .media-container > img, .post-content a.media-container[target="_blank"] > img',
          MOVE = 320, SNAP = 220, EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)',
          MAX_ZOOM = 5,                    // times the size that fits the screen (more if the file has more detail)
          SLOP = 6,                        // px that a finger can move in a tap
          STRIP = 14,                      // px under the close button
          PULL_CLOSE = 110,                // px down that close it
          WAIT = 250;                      // ms that the opening waits for the picture, at most
    if (!window.HTMLDialogElement)         // an old browser: the link of the post opens the file
        return;
    let viewer = null,                     // what is open: { dialog, img, shade, source, fit, s, x, y, ... }
        opening = false;                   // waiting for the picture to open it

    const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
    const css = v => `translate(${v.x}px, ${v.y}px) scale(${v.s})`;
    /**
     * The picture whole on the screen, centred, and never bigger than the file. x, y: its top left corner.
     * Measured on the one of the page: the one of the viewer may have to be loaded again, and until then it has no size
     */
    function fitted() {
        const w = viewer.source.naturalWidth, h = viewer.source.naturalHeight, margin = innerWidth < 768 ? 0 : 32,
              k = Math.min((innerWidth - 2 * margin) / w, (innerHeight - viewer.top - margin) / h, 1);
        return { w: w * k, h: h * k, max: Math.max(MAX_ZOOM, 1.5 / k) };
    }
    /** Where the corner can be: a side bigger than its room covers it, a smaller one is centred on the screen (under the strip) */
    function bounded(v, s, x, y) {
        const axis = (p, size, end, min) => size <= end - min ? Math.max(min, (end - size) / 2) : clamp(p, end - size, min);
        return { s, x: axis(x, v.fit.w * s, innerWidth, 0), y: axis(y, v.fit.h * s, innerHeight, v.top) };
    }
    function put(view, animated = false) {
        const v = viewer, from = getComputedStyle(v.img).transform;
        v.moving && v.moving.cancel();
        v.moving = null;
        Object.assign(v, view);
        v.img.style.transform = css(v);
        v.dialog.classList.toggle('zoomed', v.s > 1);
        if (animated && motion_ok)
            v.moving = v.img.animate([{ transform: from }, { transform: css(v) }], { duration: SNAP, easing: EASE });
    }
    /** Zoom to a scale: the point of the picture that is at (cx, cy) stays there */
    function zoom_at(s, cx, cy, animated) {
        const v = viewer, scale = clamp(s, 1, v.fit.max), k = scale / v.s;
        put(bounded(v, scale, cx - (cx - v.x) * k, cy - (cy - v.y) * k), animated);
    }
    function resize() {
        const v = viewer;
        v.top = v.close_btn.getBoundingClientRect().bottom + STRIP;
        v.stage.style.clipPath = `inset(${v.top}px 0 0)`;
        v.fit = fitted();
        v.img.style.width = v.fit.w + 'px';
        v.img.style.height = v.fit.h + 'px';
        put(bounded(v, 1, 0, 0));
    }
    /** The place of the picture on the page, as a transform of the one of the viewer */
    function home() {
        const r = viewer.source.getBoundingClientRect(), s = r.width / viewer.fit.w;
        return { s, x: r.left, y: r.top + (r.height - viewer.fit.h * s) / 2 };
    }

    async function open(source) {
        const img = document.createElement('img');
        img.src = source.currentSrc || source.src;
        opening = true;
        await Promise.race([img.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, WAIT))]);
        opening = false;
        if (!source.getClientRects().length)        // its window was closed meanwhile
            return;
        const strings = translations[curr_lang()], dialog = document.createElement('dialog');
        dialog.className = 'viewer';
        dialog.setAttribute('aria-label', source.alt);
        dialog.innerHTML = '<div class="viewer-shade"></div><div class="viewer-stage"></div><button type="button" class="viewer-close"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 3l12 12M15 3 3 15"/></svg></button>';
        const [shade, stage, close_btn] = dialog.children;
        close_btn.setAttribute('aria-label', strings.close);
        img.alt = source.alt;
        img.draggable = false;
        stage.appendChild(img);
        (source.closest('.modal') || document.body).appendChild(dialog);
        viewer = { dialog, img, shade, stage, close_btn, source, opened: performance.now(), s: 1, x: 0, y: 0, moving: null, closing: false };
        gestures(dialog, shade);
        close_btn.addEventListener('click', close);
        dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
        dialog.addEventListener('close', gone);
        window.addEventListener('resize', resize);
        dialog.showModal();
        resize();
        source.parentElement.classList.add('viewing');      // hides it: it is the one that moves
        if (motion_ok) {
            shade.animate([{ opacity: 0 }, { opacity: 1 }], { duration: MOVE, easing: 'ease-out' });
            viewer.moving = img.animate([{ transform: css(home()) }, { transform: css(viewer) }], { duration: MOVE, easing: EASE });
            // on its way it can go through the strip, and the button waits
            stage.animate([{ clipPath: 'none' }, { clipPath: 'none' }], { duration: MOVE });
            close_btn.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: MOVE });
        }
        // the page must not scroll when the browser goes back to the entry of now
        history.scrollRestoration = 'manual';
        history.pushState({ ...history.state, viewer: true }, '');
        history.scrollRestoration = 'auto';
    }
    /** Closing goes back in the history, and that (popstate) closes the viewer */
    function close() {
        if (viewer && !viewer.closing) {
            viewer.closing = true;
            history.back();
        }
    }
    function leave() {
        const v = viewer;
        v.closing = true;
        const finish = () => {
            v.source.parentElement.classList.remove('viewing');     // before: a hidden picture cannot get the focus back
            v.dialog.close();
        };
        if (!motion_ok)
            return finish();
        v.stage.style.clipPath = 'none';
        v.close_btn.style.visibility = 'hidden';
        const now = getComputedStyle(v.img).transform, options = { duration: MOVE, easing: EASE, fill: 'forwards' };
        v.shade.animate([{ opacity: getComputedStyle(v.shade).opacity }, { opacity: 0 }], options);
        v.img.animate([{ transform: now }, { transform: css(home()) }], options).onfinish = finish;
    }
    function gone() {
        const v = viewer;
        viewer = null;
        window.removeEventListener('resize', resize);
        v.source.parentElement.classList.remove('viewing');     // (if the browser closed it by itself)
        v.dialog.remove();
    }
    window.addEventListener('popstate', () => {
        if (viewer)
            leave();
        else if (history.state && history.state.viewer)     // the forward button: there is nothing to show there
            history.back();
    });
    if (history.state && history.state.viewer)              // the page was reloaded with the viewer open
        history.back();

    function gestures(dialog, shade) {
        const fingers = new Map();
        let start = null,       // when the last finger went down or up: { x, y (middle), gap, view }
            moved = false, pull = 0;
        const grip = () => {
            const [a, b = a] = fingers.values();
            return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.hypot(a.x - b.x, a.y - b.y) };
        };
        const restart = () => start = fingers.size ? { ...grip(), view: { s: viewer.s, x: viewer.x, y: viewer.y } } : null;
        const on_button = e => e.target.closest('.viewer-close');

        dialog.addEventListener('pointerdown', e => {
            if (viewer.closing || on_button(e) || e.button > 0 || fingers.size > 1)
                return;
            dialog.setPointerCapture(e.pointerId);
            if (!fingers.size)
                moved = false;
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (fingers.size > 1)
                moved = true;
            restart();
        });
        dialog.addEventListener('pointermove', e => {
            if (!fingers.has(e.pointerId) || viewer.closing)
                return;
            fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            const now = grip(), dx = now.x - start.x, dy = now.y - start.y, { view } = start;
            if (!moved && Math.hypot(dx, dy) < SLOP)
                return;
            moved = true;
            dialog.classList.add('dragging');
            if (fingers.size > 1) {
                const s = clamp(view.s * now.gap / (start.gap || 1), 1, viewer.fit.max), k = s / view.s;
                put(bounded(viewer, s, now.x - (start.x - view.x) * k, now.y - (start.y - view.y) * k));
            } else if (view.s > 1)
                put(bounded(viewer, view.s, view.x + dx, view.y + dy));
            else if (e.pointerType !== 'mouse') {       // whole on the screen: a finger pulls it down to close it
                pull = Math.max(0, dy);
                put({ s: 1, x: view.x + (pull && dx), y: view.y + pull });
                shade.style.opacity = 1 - Math.min(pull / 400, 0.6);
            }
        });
        const up = e => {
            if (!fingers.delete(e.pointerId) || viewer.closing)
                return;
            if (fingers.size)
                return restart();
            dialog.classList.remove('dragging');
            if (pull > PULL_CLOSE && e.type === 'pointerup')
                return close();
            if (pull || (viewer.s === 1 && moved)) {
                pull = 0;
                shade.style.opacity = '';
                put(bounded(viewer, 1, 0, 0), true);
            }
            // a click closes it (not the second one of who opened it with a double click)
            if (!moved && e.type === 'pointerup' && performance.now() - viewer.opened > MOVE)
                close();
        };
        dialog.addEventListener('pointerup', up);
        dialog.addEventListener('pointercancel', up);

        dialog.addEventListener('wheel', e => {
            e.preventDefault();
            if (viewer.closing || fingers.size)
                return;
            const dy = clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120);
            zoom_at(viewer.s * Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0025)), e.clientX, e.clientY);    // ctrl: a pinch on a trackpad
        }, { passive: false });

        const STEP = 80, keys = {
            Escape: close,
            '+': () => zoom_at(viewer.s * 1.5, innerWidth / 2, innerHeight / 2, true),
            '-': () => zoom_at(viewer.s / 1.5, innerWidth / 2, innerHeight / 2, true),
            0: () => zoom_at(1, 0, 0, true),
            ArrowLeft: () => put(bounded(viewer, viewer.s, viewer.x + STEP, viewer.y), true),
            ArrowRight: () => put(bounded(viewer, viewer.s, viewer.x - STEP, viewer.y), true),
            ArrowUp: () => put(bounded(viewer, viewer.s, viewer.x, viewer.y + STEP), true),
            ArrowDown: () => put(bounded(viewer, viewer.s, viewer.x, viewer.y - STEP), true)
        };
        dialog.addEventListener('keydown', e => {
            const key = e.key === '=' ? '+' : e.key;
            if (key in keys && !e.ctrlKey && !e.metaKey && !e.altKey) {
                e.preventDefault();
                if (!viewer.closing)
                    keys[key]();
            }
        });
        // the project window behind has its own wheel, finger, click and key actions (and the page, its scroll)
        ['wheel', 'touchstart', 'touchmove', 'click', 'mousedown', 'keydown'].forEach(type =>
            dialog.addEventListener(type, e => e.stopPropagation(), { passive: true }));
    }

    const ready = img => img.naturalWidth > 0 && !img.closest('.media-failed') && !viewer && !opening;
    document.addEventListener('click', e => {
        const target = e.target.closest('.media-container'), img = target && target.querySelector(':scope > img');
        if (!img || !img.matches(TARGETS) || !ready(img) || e.ctrlKey || e.metaKey || e.shiftKey)    // (those open the link in a tab)
            return;
        if (!target.matches('a') && e.target !== img)
            return;
        e.preventDefault();
        open(img);
    });
    // In the project windows the picture is not a link: it needs the keyboard way in
    document.querySelectorAll('.modal .media-container > img').forEach(img => {
        img.classList.add('zoomable');
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
        img.addEventListener('keydown', e => {
            if ((e.key === 'Enter' || e.key === ' ') && ready(img)) {
                e.preventDefault();
                e.stopPropagation();
                open(img);
            }
        });
    });
})();

/**
 * Changes the navbar between its two states (transparent at the top of the page, orange bar once scrolled) and, on
 * desktop, animates the items from where they were to where they end up. init_nav() below replaces this with the
 * animated version; this one just makes the change (phones, reduced motion, pages without a menu).
 */
let navbar_morph = change => change();

/**
 * NAVIGATION (desktop): one short bar that glides under the active item, and to the item under the pointer
 * while it hovers the menu (smaller), going back when it leaves. On small screens the active item has a mark at the edge.
 * The bar sits under the text of the item, centred on the text only (not on the icon or on the whole box).
 * When the navbar changes state on scroll, each item glides from its place to the one it has in the other state
 * (navbar_morph, FLIP: measure before, change, measure after, play the difference).
 * When an item is clicked the bar goes straight to it and stays there while the page scrolls to the section:
 * the scroll-spy takes over again once the scroll has stopped (or as soon as the user scrolls by hand).
 *
 * The active item is set here and not by Bootstrap's scroll-spy, which measures the sections once and keeps
 * those numbers: when the page changes height afterwards (pictures that load late, the portfolio filter, the
 * language switch) it goes out of sync and stays that way. This one measures again on every update, with
 * offsetTop, which is not moved by the entrance animations (they use transform). It only runs where the page
 * has the sections: elsewhere (the blog) the active item is the one written in the HTML.
 */
(function init_nav() {
    const list = document.querySelector('#navbar .navbar-nav');
    if (!list)
        return;
    const nav = list.closest('.navbar'),
          items = Array.from(list.querySelectorAll('.nav-item')).filter(li => li.querySelector('.nav-under'));
    const bar = document.createElement('span');
    bar.className = 'nav-indicator';
    bar.setAttribute('aria-hidden', 'true');
    list.appendChild(bar);

    // ---- The bar
    const visible = li => li && li.offsetParent !== null && li.offsetWidth > 0;
    const activeItem = () => items.find(li => li.querySelector('.nav-link.active')) || null;
    let hovered = null;
    const BAR_GAP = 7;   // px between the text and the bar
    // Source code and download are an icon whose text slides out (.open). Once there is one, it stays until the pointer
    // leaves the navbar or the other one takes its place: they move at the same time, so the rest of the menu hardly moves
    const reveals = Array.from(list.querySelectorAll('.nav-link-reveal'));
    const text_width = link => Math.ceil(link.querySelector('.nav-reveal > span').getBoundingClientRect().width);
    const reveal_width = link => link.classList.contains('open') ? text_width(link) : 0;
    const measure_reveals = () => reveals.forEach(link => link.style.setProperty('--reveal-width', text_width(link) + 'px'));
    const reveal = link => {
        measure_reveals();
        reveals.forEach(l => l.classList.toggle('open', l === link));
        place();
    };
    // Where the text of an item is, in px from the top left of the list: the box of its letters, not the line box
    // (which has padding and leading) nor the icon next to it. Both rects are read in the same frame, so a
    // transform on a parent cancels out.
    const textBox = li => {
        const link = li.querySelector('.nav-link');
        const label = link && Array.from(link.children).find(c => c.tagName === 'SPAN' && c.textContent.trim() && c.getClientRects().length);
        const range = document.createRange();
        // (the words alone: the texts that slide out have a gap before them, inside the label)
        range.selectNodeContents(label && label.querySelector('[data-string]') || label || link.querySelector('i') || link);
        const rects = Array.from(range.getClientRects()).filter(r => r.width && r.height);
        const box = rects.length ? rects : [li.getBoundingClientRect()];
        const origin = list.getBoundingClientRect();
        // The texts that slide out or in before this item push it: what they still have to move is counted already, so
        // that the bar goes straight to where the item will be
        const pushed = reveals.filter(l => l !== link && l.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING)
                              .reduce((sum, l) => sum + reveal_width(l) - l.querySelector('.nav-reveal').offsetWidth, 0);
        return {
            x: (Math.min(...box.map(r => r.left)) + Math.max(...box.map(r => r.right))) / 2 - origin.left + pushed,
            bottom: Math.max(...box.map(r => r.bottom)) - origin.top
        };
    };
    let morphing = false;   // the items are gliding: the bar waits for them (navbar_morph places it by itself)
    // (force is compared with true because place is also an event handler, which gets an event)
    const place = force => {
        if (morphing && force !== true)
            return;
        const li = visible(hovered) ? hovered : activeItem();
        if (!visible(li)) {
            bar.classList.remove('ready');
            return;
        }
        const text = textBox(li);
        bar.style.setProperty('--nav-x', text.x + 'px');
        bar.style.setProperty('--nav-y', text.bottom + BAR_GAP + 'px');
        bar.classList.toggle('preview', li === hovered && li !== activeItem());
        // the first time it just appears where it goes, it does not fly in from the corner
        if (!bar.classList.contains('ready'))
            requestAnimationFrame(() => bar.classList.add('ready'));
    };
    // The bar follows the pointer only when the pointer really moves. When the menu moves under a pointer that is
    // still (a click that scrolls the page, the navbar changing state, the language switch) the browser reports a
    // new item as hovered, and the bar would jump to whichever one happened to land under it.
    let lastX = null, lastY = null;
    list.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch' || (e.clientX === lastX && e.clientY === lastY))
            return;
        lastX = e.clientX;
        lastY = e.clientY;
        const li = e.target.closest && e.target.closest('.nav-item');
        if (items.includes(li) && li !== hovered) {
            hovered = li;
            place();
        }
    });
    // Keyboard focus counts as hovering too, but not the focus a mouse click leaves on the link
    items.forEach(li => li.addEventListener('focusin', e => {
        if (e.target.matches && e.target.matches(':focus-visible')) {
            hovered = li;
            place();
        }
    }));
    list.addEventListener('pointerleave', () => { hovered = null; place(); });
    list.addEventListener('focusout', () => { hovered = null; place(); });

    reveals.forEach(link => {
        link.addEventListener('pointerenter', () => reveal(link));
        link.addEventListener('focus', () => link.matches(':focus-visible') && reveal(link));
        link.addEventListener('blur', () => nav.matches(':hover') || reveal(null));
    });
    nav.addEventListener('pointerleave', () => reveal(null));
    if (window.ResizeObserver)
        new ResizeObserver(place).observe(list);    // language switch, the bar changing height when scrolling...
    window.addEventListener('resize', place);
    window.addEventListener('relayout', () => { measure_reveals(); place(); });   // sent by switch_language(), once the new words are in
    if (nav)
        nav.addEventListener('transitionend', place);
    if (document.fonts !== undefined)
        document.fonts.ready.then(place);

    // ---- The navbar changing state: every item glides to its place in the other state
    // Items that stay move from their old place to their new one. Items that go (or come) have no place in the
    // other state: they travel to the middle of the label they belong to (the nearest one that stays), which is
    // moving too, and what comes starts from there. What goes is gone after the first half of the move.
    const MORPH = 600, MORPH_EASE = 'cubic-bezier(0.45, 0.05, 0.2, 1)',   // soft start and soft landing
          LEAVE = 0.5,  // what goes is gone after this fraction of the move
          SLIDE = 14;   // px the brand slides when it comes or goes
    // What comes in appears late and quickly: it starts from where its neighbour was, and must not be seen peeking
    // out next to it. The brand is the other way round: it is quick to leave and appears just after the bar does
    const COMES = { delay: 150, duration: 250, easing: 'ease-out', fill: 'backwards' },
          BRAND_IN = { delay: 80, duration: 260, easing: 'ease-out', fill: 'backwards' },
          BRAND_OUT = { duration: 160, easing: 'ease-in', fill: 'forwards' };
    let running = [], ghostLayer = null;
    const showing = el => el && el.offsetParent !== null;
    // The menu slides in when the page opens (animate-down): until that is over its items are not where they will be
    // (and a page that opens already scrolled changes state during it), so nothing glides yet
    const entering = () => {
        const slide = nav.querySelector('.animate-down');
        return !!slide && (!slide.classList.contains('animated') || slide.getAnimations().length > 0);
    };
    const centre = r => [r.left + r.width / 2, r.top + r.height / 2];
    // The orange bar keeps the height of the scrolled navbar (see style.css), which is what it has now if it is scrolled
    const measureBar = () => {
        if (nav && !nav.classList.contains('navbar-top'))
            nav.style.setProperty('--bar-h', nav.offsetHeight + 'px');
    };
    window.addEventListener('resize', measureBar);
    measureBar();
    navbar_morph = change => {
        const wide = window.matchMedia('(min-width: 992px)').matches,
              calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!nav || document.readyState !== 'complete' || entering() || !wide || calm || !Element.prototype.animate) {
            change();
            measureBar();
            return;
        }
        // 1. Where everything is now (including whatever is still gliding from an earlier change)
        const rectOf = el => el.getBoundingClientRect();
        const links = Array.from(list.querySelectorAll('.nav-link')).filter(showing)
                           .map(link => {
                               const label = link.querySelector(':scope > span:not(.nav-reveal)');
                               return { link, label: showing(label) ? label : null, icon: link.querySelector(':scope > i') };   // (the links that are only an icon have no label)
                           });
        links.forEach(m => { m.rect = rectOf(m.link); m.from = m.label ? rectOf(m.label) : null; m.iconRect = showing(m.icon) ? rectOf(m.icon) : null; });
        const lang = list.querySelector('.lang-switch'),
              langFrom = showing(lang) ? rectOf(lang) : null;
        const brand = nav.querySelector('.navbar-brand'),
              brandWas = showing(brand) ? rectOf(brand) : null;
        const barFrom = bar.classList.contains('ready') ? rectOf(bar) : null;
        // 2. Stop what is running, make the change and place the bar for the final layout
        hovered = null;   // the items are about to move under the pointer: it hovers nothing until it moves again
        running.forEach(a => a.cancel());
        running = [];
        if (ghostLayer)
            ghostLayer.remove();
        ghostLayer = null;
        change();
        measureBar();
        // The bar goes to its final place in the menu at once, and the difference with where it was on the window is
        // played like the items' (the menu itself jumps, so a transition inside it would not follow them). Its colour
        // changes with the navbar, white on the orange bar and orange on the photo: at once, it would be orange on
        // the still orange bar for a moment and look like it blinked
        bar.style.transition = 'width .25s ease, margin-left .25s ease, opacity .2s linear, background-color .3s ease-out';
        place(true);
        morphing = true;
        // 3. Play the difference
        const play = (el, frames, opts) => { const a = el.animate(frames, { easing: MORPH_EASE, duration: MORPH, ...opts }); running.push(a); return a; };
        const fade = (el, from, to, opts) => play(el, [{ opacity: from }, { opacity: to }], { easing: 'linear', ...opts });
        const move = (el, dx, dy) => (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) &&
                                     play(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }]);
        if (barFrom && bar.classList.contains('ready')) {
            const to = rectOf(bar),
                  dx = barFrom.left + barFrom.width / 2 - (to.left + to.width / 2), dy = barFrom.top - to.top;
            // Played with `translate`, which adds to the bar's place in the menu (`transform`) instead of replacing it
            if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5)
                play(bar, [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }]);
        }
        // Items that stay: where each label was and is gives how far its link (and the icon in it) has to glide
        const stay = [];
        links.forEach(m => {
            if (!m.label || !showing(m.label))
                return;
            const to = rectOf(m.label);
            m.move = [to.left - m.from.left, to.top - m.from.top];   // where the item goes, in px
            stay.push(m);
            move(m.link, -m.move[0], -m.move[1]);
        });
        if (langFrom && showing(lang)) {
            const to = rectOf(lang);
            move(lang, langFrom.left - to.left, langFrom.top - to.top);
        }
        // The label that stays and is nearest to a point
        const nearest = (point, at) => {
            let best = null, bestD = Infinity;
            stay.forEach(m => {
                const c = centre(at(m)), d = Math.hypot(c[0] - point[0], c[1] - point[1]);
                if (d < bestD) { bestD = d; best = m; }
            });
            return best;
        };
        // From a place to the middle of the label where it ends up: what goes travels this far, what comes starts this far
        const towards = (anchor, from) => {
            if (!anchor)
                return [0, 0];
            const c = centre(anchor.from);
            return [c[0] + anchor.move[0] - from[0], c[1] + anchor.move[1] - from[1]];
        };
        const awayFrom = (anchor, to) => {
            if (!anchor)
                return [0, 0];
            const c = centre(anchor.from);
            return [c[0] - to[0], c[1] - to[1]];
        };
        // Copies of what goes, where it was: the navbar is fixed at the corner, so window coordinates are its own
        ghostLayer = document.createElement('ul');
        ghostLayer.className = 'navbar-nav';
        ghostLayer.setAttribute('aria-hidden', 'true');
        // (behind the real items, so a copy that goes past one, like the language switch, does it underneath)
        ghostLayer.style.cssText = 'position:absolute;z-index:-1;left:0;top:0;width:100%;height:100%;margin:0;padding:0;display:block;pointer-events:none;overflow:visible';
        nav.appendChild(ghostLayer);
        // The copy is built with other styles than the original, so what is inside it does not land exactly where it
        // was: `probe` says which element inside it to compare (a selector) and where that one was, and the copy is
        // moved by the difference, so that nothing jumps when it takes the place of the original
        const leave = (node, rect, by, extra, probe, fadeOut = { duration: MORPH * LEAVE, fill: 'forwards' }) => {
            node.style.cssText += `;position:absolute;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;margin:0;${extra}`;
            ghostLayer.appendChild(node);
            const mark = node.matches(probe.selector) ? node : node.querySelector(probe.selector);
            if (mark) {
                const at = rectOf(mark);
                node.style.left = (rect.left + probe.rect.left - at.left) + 'px';
                node.style.top = (rect.top + probe.rect.top - at.top) + 'px';
            }
            fade(node, 1, 0, fadeOut);   // gone while it is still travelling
            play(node, [{ transform: 'none' }, { transform: `translate(${by[0]}px, ${by[1]}px)` }]);
        };
        links.forEach(m => {
            if (showing(m.link)) {
                // The link stays; its icon may go
                if (m.iconRect && !showing(m.icon)) {
                    const wrap = document.createElement('a'),
                          icon = m.icon.cloneNode(true);
                    wrap.className = m.link.className;
                    icon.style.setProperty('display', 'inline-block', 'important');
                    wrap.appendChild(icon);
                    leave(wrap, m.iconRect, towards(m.move ? m : nearest(centre(m.iconRect), x => x.from), centre(m.iconRect)),
                          'display:block;padding:0;line-height:' + m.iconRect.height + 'px', { selector: 'i', rect: m.iconRect });
                }
                return;
            }
            // The whole link goes (source code, download)
            const copy = m.link.cloneNode(true);
            copy.style.setProperty('display', 'block', 'important');
            // (the icons inside are hidden by the rules of the scrolled navbar, which the copy lives in)
            copy.querySelectorAll('i').forEach(i => i.style.setProperty('display', 'inline-block', 'important'));
            leave(copy, m.rect, towards(nearest(centre(m.rect), x => x.from), centre(m.rect)), 'padding:0;height:' + m.rect.height + 'px',
                  m.label ? { selector: ':scope > span', rect: m.from } : { selector: 'i', rect: m.iconRect });
        });
        // What was not there and is now: comes in from the middle of its label, where that was
        const before = new Set(links.map(m => m.link)), iconsBefore = new Set(links.filter(m => m.iconRect).map(m => m.icon));
        Array.from(list.querySelectorAll('.nav-link')).filter(a => showing(a) && !before.has(a)).forEach(a => {
            const from = awayFrom(nearest(centre(rectOf(a)), x => x.label ? rectOf(x.label) : x.rect), centre(rectOf(a)));
            fade(a, 0, 1, COMES);
            move(a, from[0], from[1]);
        });
        // (an icon of a link that stays starts from the middle of that link's own label, in the link's own frame)
        Array.from(list.querySelectorAll('.nav-link > i')).filter(i => showing(i) && !iconsBefore.has(i)).forEach(i => {
            fade(i, 0, 1, COMES);
            const label = i.parentElement.querySelector(':scope > span');
            if (showing(label)) {
                const l = centre(rectOf(label)), c = centre(rectOf(i));
                play(i, [{ translate: `${l[0] - c[0]}px ${l[1] - c[1]}px` }, { translate: '0 0' }]);
            }
        });
        // The brand slides and fades
        if (showing(brand) && !brandWas) {
            fade(brand, 0, 1, BRAND_IN);
            move(brand, -SLIDE, 0);
        } else if (!showing(brand) && brandWas) {
            const copy = brand.cloneNode(true);
            copy.style.setProperty('display', 'block', 'important');
            copy.style.margin = '0';
            const holder = document.createElement('span');
            holder.appendChild(copy);
            leave(holder, brandWas, [-SLIDE, 0], '', { selector: '.navbar-brand', rect: brandWas }, BRAND_OUT);
        }
        // 4. When all is over, give the bar back its own transition and let it follow the layout again
        const mine = running.slice();
        Promise.all(mine.map(a => a.finished.catch(() => null))).then(() => {
            if (running.length !== mine.length || running.some((a, i) => a !== mine[i]))
                return;   // another change took over
            running = [];
            if (ghostLayer)
                ghostLayer.remove();
            ghostLayer = null;
            morphing = false;
            bar.style.transition = '';
            place();
        });
    };

    // ---- Which item is active
    const entries = Array.from(list.querySelectorAll('.nav-link[href^="#"]:not([data-bs-toggle])')).map(a => {
        const id = a.getAttribute('href').slice(1);
        return { link: a, target: id === '' ? null : document.getElementById(id) };   // "#" is the top
    });
    if (!entries.some(e => e.target)) {
        place();
        return;
    }
    const LINE = 222;   // px from the top of the window: a section is the current one once its top is above this line
    const pageTop = el => {
        let top = 0;
        for (let e = el; e; e = e.offsetParent)
            top += e.offsetTop;
        return top;
    };
    let shown = -1;
    const setCurrent = current => {
        if (current === shown)
            return;   // (this runs while scrolling)
        shown = current;
        entries.forEach((e, i) => e.link.classList.toggle('active', i === current));
        place();
    };
    // After a click on an item, the page scrolls to its section on its own (smooth scrolling). The bar goes to the
    // item at once and the spy waits: otherwise the bar would run through every section on the way.
    let locked = false, lockTimer = 0, lockFailsafe = 0;
    const unlock = () => {
        if (!locked)
            return;
        locked = false;
        clearTimeout(lockTimer);
        clearTimeout(lockFailsafe);
        update();
    };
    const lock = i => {
        locked = true;
        setCurrent(i);
        clearTimeout(lockTimer);
        lockTimer = setTimeout(unlock, 350);          // if the click does not move the page at all
        clearTimeout(lockFailsafe);
        lockFailsafe = setTimeout(unlock, 3000);      // never stay locked
    };
    const update = () => {
        if (locked)
            return;
        const y = window.scrollY;
        let current = 0;
        entries.forEach((e, i) => { if ((e.target ? pageTop(e.target) : 0) <= y + LINE) current = i; });
        // At the very bottom the last item wins, even if its section is too short to reach the line
        if (y + window.innerHeight >= document.documentElement.scrollHeight - 2)
            current = entries.length - 1;
        setCurrent(current);
    };
    entries.forEach((e, i) => e.link.addEventListener('click', ev => {
        if (!ev.defaultPrevented && ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
            hovered = null;   // it is the active item now
            lock(i);
        }
    }));
    // The scroll is over (scrollend where it exists, else 150 ms without scroll events); the user taking over also ends it
    const settle = () => { clearTimeout(lockTimer); lockTimer = setTimeout(unlock, 150); };
    if ('onscrollend' in window)
        window.addEventListener('scrollend', unlock);
    ['wheel', 'touchstart', 'keydown'].forEach(t => window.addEventListener(t, unlock, { passive: true }));
    let queued = false;
    const schedule = () => {
        if (queued)
            return;
        queued = true;
        requestAnimationFrame(() => { queued = false; update(); });
    };
    window.addEventListener('scroll', () => { if (locked) settle(); schedule(); }, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('load', schedule);
    window.addEventListener('hashchange', schedule);
    if (window.ResizeObserver)
        new ResizeObserver(schedule).observe(document.body);   // the page changes height: measure again
    if (document.fonts !== undefined)
        document.fonts.ready.then(schedule);
    update();
})();

/**
 * ABOUT CARD, ROLE: the line under the name is set as wide as the name in the language where it is longest (never smaller
 * than its normal size), and the others use that same size, so the card does not change height with the language.
 * The size goes in --role-size, which only the screen styles use, so the PDF keeps its own.
 */
function fit_role() {
    const name = document.querySelector('#about h1'),
          role = document.querySelector('#about h2.profile-position');
    if (!name || !role)
        return;
    const lines = document.createRange();
    lines.selectNodeContents(name);
    const rects = Array.from(lines.getClientRects());
    if (!rects.length)
        return;
    const nameWidth = Math.max(...rects.map(r => r.width)),
          wrapped = new Set(rects.map(r => Math.round(r.top))).size > 1;
    // Font size that makes a text as wide as the name (the width of the text in one line is measured per px of font size)
    const cs = getComputedStyle(role), probe = document.createElement('span');
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${cs.fontStyle} ${cs.fontWeight} 100px ${cs.fontFamily};letter-spacing:${cs.letterSpacing}`;
    document.body.appendChild(probe);
    const texts = [role.innerHTML, ...Object.values(translations).map(t => t['role_short']).filter(Boolean)],
          perPx = Math.max(...texts.map(text => {
              probe.innerHTML = text;
              return probe.getBoundingClientRect().width / 100;
          }));
    probe.remove();
    // if the name wraps there is no width to match
    const size = Math.min(26, Math.max(16, wrapped || !perPx ? 0 : nameWidth / perPx));
    role.style.setProperty('--role-size', size.toFixed(2) + 'px');
}
if (document.fonts !== undefined)
    document.fonts.ready.then(fit_role);
let fit_role_timer = 0;
window.addEventListener('resize', () => { clearTimeout(fit_role_timer); fit_role_timer = setTimeout(fit_role, 100); });
fit_role();


/**
 * EMAIL PLACEHOLDER: until it is clicked, the hidden part of the address of the about card is a pill
 * (nothing to do with the real value, which only reaches the page on click). While the pointer is over it
 * a light sweeps across it, like a loading placeholder. On click the pill shrinks into the address as its
 * letters fade in.
 * The pill floats over the "******" of the page, which is kept as invisible text: that way the underline
 * under it is the one of the link, the same as under the rest of the address. It is plain HTML and CSS
 * (see style.css), the script only sizes it and plays the reveal.
 */
function init_email_placeholder() {
    const link = document.querySelector('#about .mailto_link');
    const slot = link && link.querySelector('[data-string="email_addr"]');
    const holder = link && link.parentElement;   // the block the pill is positioned in
    if (!slot)
        return null;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          H = 22,          // line height of the row, in css px
          PILL_H = 8,      // height of the pill, in css px
          DURATION = 600;  // time the reveal takes, in ms
    const pill = document.createElement('span');
    pill.className = 'email-pill';
    pill.setAttribute('aria-hidden', 'true');
    holder.appendChild(pill);                    // after the link, so that the CSS can see when it is hovered
    link.classList.add('email-hidden');
    link.setAttribute('role', 'button');
    link.tabIndex = 0;
    // The light sweeps across the pill while it is hovered (or has the focus). When that ends it fades out
    // quickly (the CSS does that with .leaving), and the sweep stops once it is gone
    let fade = 0;
    if (!reduced) {
        const on = () => {
            clearTimeout(fade);
            pill.classList.remove('leaving');
            pill.classList.add('sweeping');
        };
        const off = () => {
            if (!pill.classList.contains('sweeping'))
                return;
            pill.classList.add('leaving');
            fade = setTimeout(() => pill.classList.remove('sweeping', 'leaving'), 220);
        };
        link.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') on(); });
        link.addEventListener('pointerleave', off);
        link.addEventListener('focus', on);
        link.addEventListener('blur', off);
    }
    const probe = document.createElement('canvas').getContext('2d');
    let busy = false, mid = 12.3;   // mid: height of the middle of the "@" in the row, in css px
    const font = () => {
        const cs = getComputedStyle(link);
        return `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    };
    const setPill = (w, h, opacity) => {
        pill.style.width = w + 'px';
        pill.style.height = Math.max(0, h) + 'px';
        pill.style.top = (mid - h / 2) + 'px';
        pill.style.opacity = opacity;
    };
    // The pill is as wide as the placeholder and centred on the "@", which is what the eye compares it with
    const place = () => {
        probe.font = font();
        const x = probe.measureText('x'), at = probe.measureText('@'),
              base = (H - (x.fontBoundingBoxAscent + x.fontBoundingBoxDescent)) / 2 + x.fontBoundingBoxAscent,
              m = base - (at.actualBoundingBoxAscent - at.actualBoundingBoxDescent) / 2;
        if (Number.isFinite(m))                  // old browsers do not have these metrics: the default does
            mid = m;
        setPill(slot.getBoundingClientRect().width - 1, PILL_H, 1);
    };
    place();
    if (document.fonts !== undefined)
        document.fonts.ready.then(() => { if (!busy) place(); });
    window.addEventListener('resize', () => { if (!busy) place(); });

    const finish = () => {
        busy = true;
        pill.remove();
        slot.style.cssText = '';
        link.classList.remove('email-hidden');
        link.removeAttribute('role');
        link.removeAttribute('aria-label');
        link.removeAttribute('tabindex');
    };
    const reveal = (text, done) => {
        if (busy)
            return;
        busy = true;
        if (reduced) {
            finish();
            done();
            return;
        }
        const f = font(), w0 = slot.getBoundingClientRect().width, t0 = performance.now();
        probe.font = f;
        const wR = Math.ceil(probe.measureText(text).width) + 1;
        // The real text goes into the page now, still invisible, and takes the width of the placeholder
        // (through letter-spacing), so that the underline under it is the one of the link all the way
        slot.textContent = text;
        const spacing = w => slot.style.letterSpacing = ((w - wR) / text.length) + 'px';
        spacing(w0);
        // Its letters fade in while the pill shrinks into them
        slot.style.transition = `color ${DURATION * 0.5}ms ease ${DURATION * 0.3}ms`;
        void slot.offsetWidth;
        slot.style.color = getComputedStyle(link).color;
        const ease = t => 1 - Math.pow(1 - t, 3),
              clamp = t => Math.min(1, Math.max(0, t)),
              smooth = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); };
        const frame = now => {
            const t = Math.min(1, (now - t0) / DURATION),
                  w = w0 + (wR - w0) * ease(clamp(t / 0.8));
            spacing(w);
            setPill(w - 1, PILL_H * (1 - smooth(0.3, 1, t)), 1 - smooth(0.45, 1, t));
            if (t < 1)
                requestAnimationFrame(frame);
            else {
                finish();
                done();
            }
        };
        requestAnimationFrame(frame);
    };
    return { reveal, finish };
}
email_placeholder = init_email_placeholder();
