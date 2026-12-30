import { h, useRef, useState, useMemo, useEffect } from '../../js/core/runtime.js';
import { Avatar, choices, presetPath } from '../../js/components/Avatar.js';
import { teams, appearanceOf, selectedTeam } from '../../js/core/theme.js';
import { request } from '../../js/services/api.js';
import { artwork } from './art.js';
import { skyline } from './skyline.js';
import { cropEditor } from './crop.js';

function Icon({ name }) {
  return useMemo(() => artwork(name), [name]);
}
export const glyph = (name) => h(Icon, { name });
const button = (label, action, cls, ...children) =>
  h(
    'button',
    { type: 'button', className: cls, 'aria-label': label, title: label, onClick: action },
    ...children
  );
export function Banner({ account, edit, pick, drop, prefs, busy }) {
  const u = { ...account.user, ...account.identity },
    club = teams.get(account.profile.favoriteTeam),
    alias = selectedTeam(prefs)?.alias;
  const city = useMemo(() => skyline(alias), [alias]);
  const display = u.displayName || u.username || 'Courtside fan';
  return h(
    'section',
    { className: 'profile-hero', 'aria-label': 'Profile' },
    h('div', { className: 'profile-city' }, city),
    h(
      'button',
      {
        type: 'button',
        id: 'choose-photo',
        className: 'profile-pick',
        'aria-label': 'Change profile photo',
        disabled: !!busy,
        onClick: pick,
        ...drop,
      },
      h(Avatar, { u, frame: u.frame !== false }),
      h('span', null, glyph('camera'))
    ),
    h(
      'div',
      { className: 'profile-who' },
      h('h2', null, display),
      u.username && h('p', null, '@' + u.username),
      club &&
        h(
          'div',
          { className: 'profile-club' },
          h('img', {
            src: club.logo,
            key: club.alias,
            alt: '',
            onError: (e) => (e.target.hidden = true),
          }),
          club.name
        )
    ),
    h(
      'button',
      { className: 'fan-btn', id: 'edit-profile', disabled: !!busy, onClick: edit },
      glyph('edit'),
      'Edit profile'
    )
  );
}
export function Appearance({ prefs, account, change, busy }) {
  const active = selectedTeam(prefs)?.alias,
    frame = account.identity.frame !== false;
  const choose = (value) => window.CourtPersonal?.setAppearance(value);
  const list = ['GSW', 'CHI', 'LAL', 'BOS', 'BKN', 'DAL'];
  if (active && !list.includes(active)) list[5] = active;
  const mode = appearanceOf(prefs);
  return h(
    'section',
    { className: 'fan-panel profile-look' },
    h('h2', null, glyph('palette'), 'Appearance'),
    h('p', null, 'Choose your mode and team colors.'),
    h(
      'div',
      { className: 'profile-mode', style: { '--slot': ['light', 'dark', 'system'].indexOf(mode) } },
      ['light', 'dark', 'system'].map((m, i) =>
        h(
          'button',
          { 'aria-pressed': mode === m, onClick: () => choose({ mode: m }) },
          glyph(['sun', 'moon', 'monitor'][i]),
          m
        )
      )
    ),
    h(
      'div',
      { className: 'fan-between' },
      h('strong', null, 'Team theme'),
      button(
        'All 30 teams',
        () => document.getElementById('iq-customize').click(),
        'fan-link',
        'All 30 teams',
        glyph('next')
      )
    ),
    h(
      'div',
      { className: 'profile-swatches' },
      list.map((code) => {
        const t = teams.get(code);
        return h(
          'button',
          {
            key: code,
            'aria-pressed': active === code,
            title: t.name,
            onClick: () => choose({ kit: active === code ? '' : code }),
          },
          h('i', {
            style: {
              background: 'linear-gradient(153deg,' + t.primary + ' 50%,' + t.secondary + ' 50%)',
            },
          }),
          code
        );
      })
    ),
    h(
      'label',
      { className: 'profile-frame' },
      'Team color photo frame',
      h('input', {
        type: 'checkbox',
        role: 'switch',
        checked: frame,
        disabled: !!busy,
        onChange: () => change({ frame: !frame }),
      })
    )
  );
}
function upload(file, onProgress, signal) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/avatar');
    xhr.timeout = 30000;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(95, (95 * e.loaded) / e.total));
    };
    xhr.onload = () =>
      xhr.status === 200 && xhr.response?.ok
        ? resolve(xhr.response)
        : reject(Error(xhr.response?.error || 'Upload failed. Please retry.'));
    xhr.onerror =
      xhr.ontimeout =
      xhr.onabort =
        () => reject(Error('Could not upload. Check your connection and retry.'));
    const abort = () => xhr.abort();
    signal.throwIfAborted();
    signal.addEventListener('abort', abort, { once: true });
    xhr.onloadend = () => signal.removeEventListener('abort', abort);
    xhr.send(file);
  });
}
export function usePhoto({ account, photo, busy, setBusy }) {
  const file = useRef(),
    revision = useRef(0),
    task = useRef();
  const [source, setSource] = useState(null),
    [feedback, note] = useState({}),
    [progress, track] = useState(null);
  useEffect(
    () => () => {
      revision.current++;
      task.current?.abort();
    },
    []
  );
  const pick = () => {
    if (!busy) file.current.click();
  };
  function cancel() {
    if (busy) return;
    revision.current++;
    setSource(null);
    note({});
  }
  async function open(item) {
    if (!item || busy) return;
    const id = ++revision.current;
    note({});
    const local = typeof item !== 'string';
    if (local && (!['image/jpeg', 'image/png', 'image/webp'].includes(item.type) || !item.size))
      return note({ error: 'Choose a JPG, PNG or WebP image.' });
    if (local && item.size > 10 * 1024 * 1024)
      return note({ error: 'Please choose a photo of 10 MB or less.' });
    let url;
    try {
      if (local) {
        const head = new Uint8Array(await item.slice(0, 12).arrayBuffer());
        const bytes = String.fromCharCode(...head);
        const supported =
          item.type === 'image/jpeg'
            ? bytes.startsWith('\xff\xd8\xff')
            : item.type === 'image/png'
              ? bytes.startsWith('\x89PNG\r\n\x1a\n')
              : bytes.startsWith('RIFF') && bytes.slice(8) === 'WEBP';
        if (!supported) throw Error();
      }
      url = local ? URL.createObjectURL(item) : item;
      const image = new Image();
      image.src = url;
      // HTML image decoding honors EXIF orientation before canvas rendering.
      await image.decode();
      if (!image.naturalWidth || image.naturalWidth * image.naturalHeight > 60000000) throw Error();
      if (id === revision.current) setSource(image);
    } catch {
      if (id === revision.current)
        note({ error: 'Unable to open this image. Try another JPG, PNG or WebP.' });
    } finally {
      if (local && url) URL.revokeObjectURL(url);
    }
  }
  async function change(patch) {
    if (busy || task.current) return;
    const controller = (task.current = new AbortController());
    const saving = typeof patch === 'function';
    setBusy('photo');
    note({});
    revision.current++;
    try {
      if (saving) track(0);
      const reply = saving
        ? await upload(await patch(), track, controller.signal)
        : await request('/api/avatar', patch, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!reply?.ok) throw Error('Unable to save changes.');
      if (saving) track(100);
      photo(account, reply.frame !== undefined ? { frame: reply.frame } : { avatar: reply.avatar });
      setSource(null);
      note({
        success: saving
          ? 'Photo saved.'
          : reply.frame !== undefined
            ? 'Frame updated.'
            : reply.avatar
              ? 'Avatar updated.'
              : 'Initials restored.',
      });
    } catch (e) {
      if (!controller.signal.aborted) note({ error: e.message });
    } finally {
      task.current = null;
      track(null);
      setBusy('');
    }
  }
  const drop = {
    onDragOver: (e) => {
      e.preventDefault();
      e.currentTarget.classList.add('drag');
    },
    onDragLeave: (e) => e.currentTarget.classList.remove('drag'),
    onDrop: (e) => {
      e.preventDefault();
      e.currentTarget.classList.remove('drag');
      open(e.dataTransfer.files[0]);
    },
  };
  return { file, source, feedback, progress, change, drop, open, pick, cancel, account, busy };
}
export function Photos(props) {
  const { file, source, feedback, change, drop, open, pick, account, busy } = props;
  const u = { ...account.user, ...account.identity },
    saved = u.avatar && !u.avatar.startsWith('/avatars/default/');
  return h(
    'section',
    { className: 'fan-panel profile-photos' },
    h(
      'div',
      { className: 'fan-between' },
      h('h2', null, glyph('photo'), 'Profile photo'),
      saved &&
        button(
          'Remove photo',
          () => change({ preset: 'initials' }),
          'fan-link photo-remove',
          glyph('trash'),
          'Remove'
        )
    ),
    h('p', null, 'Your photo appears in the navigation bar and Courtside Arena.'),
    h('input', {
      type: 'file',
      hidden: true,
      ref: file,
      accept: 'image/jpeg,image/png,image/webp',
      onChange: (e) => {
        open(e.target.files[0]);
        e.target.value = '';
      },
    }),
    h(
      'button',
      { type: 'button', className: 'photo-drop', disabled: !!busy, onClick: pick, ...drop },
      h('span', null, glyph('upload')),
      h(
        'span',
        null,
        h('strong', null, 'Upload a photo'),
        ' or drag it here',
        h('small', null, 'JPG, PNG or WebP · Up to 10 MB')
      )
    ),
    saved &&
      button(
        'Adjust photo',
        () => open(u.avatar),
        'fan-link photo-adjust',
        glyph('crop'),
        'Adjust photo'
      ),
    h('strong', { className: 'photo-label' }, 'Or choose an avatar'),
    h(
      'div',
      { className: 'photo-choices' },
      Object.entries(choices).map(([id, name]) => {
        const avatar = presetPath(id),
          selected = avatar === (u.avatar || null);
        return h(
          'button',
          {
            key: id,
            type: 'button',
            title: name,
            'aria-label': name,
            'aria-pressed': selected,
            disabled: !!busy,
            onClick: () => !selected && change({ preset: id }),
          },
          h(Avatar, { u: { ...u, avatar } }),
          selected && h('i', null, glyph('check'))
        );
      })
    ),
    !source && feedback.error && h('p', { role: 'alert', className: 'fan-error' }, feedback.error),
    !source &&
      feedback.success &&
      h(
        'div',
        { key: feedback.success, role: 'status', className: 'photo-saved' },
        glyph('check'),
        feedback.success
      ),
    source && h(Crop, { ...props, key: 'crop' })
  );
}
function Crop({ source, cancel, change, pick, progress, feedback, account, busy }) {
  const modal = useRef(),
    save = useRef();
  useEffect(() => {
    const el = modal.current;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    save.current = cropEditor(modal.current, source);
  }, [source]);
  const control = (id, label, icon) =>
    h('button', { 'data-control': id, title: label, 'aria-label': label }, glyph(icon));
  return h(
    'dialog',
    {
      ref: modal,
      className: 'profile-modal photo-editor',
      'aria-label': 'Adjust photo',
      onCancel: (e) => {
        e.preventDefault();
        cancel();
      },
    },
    h(
      'div',
      { className: 'fan-between' },
      h('h2', null, 'Adjust photo'),
      button('Close', cancel, 'fan-edit fan-btn', glyph('x'))
    ),
    h('p', null, 'Drag to reposition. Pinch or use the slider to zoom.'),
    h(
      'div',
      { className: 'crop-stage', inert: busy ? true : null },
      h('canvas', {
        width: 600,
        height: 600,
        tabIndex: 0,
        'aria-label': 'Use the arrow keys to reposition the photo',
      })
    ),
    h(
      'fieldset',
      { className: 'crop-row', disabled: !!busy },
      control('less', 'Zoom out', 'minus'),
      h('input', {
        type: 'range',
        'data-control': 'zoom',
        min: 1,
        max: 4,
        step: 0.01,
        'aria-label': 'Zoom',
      }),
      control('more', 'Zoom in', 'plus'),
      control('rotate', 'Rotate clockwise', 'rotate'),
      control('reset', 'Reset position', 'reset')
    ),
    h(
      'div',
      { className: 'crop-preview' },
      'Navigation preview',
      h('canvas', { width: 96, height: 96, className: account.identity.frame ? 'framed' : '' }),
      h('strong', null, account.user.username),
      glyph('down')
    ),
    progress !== null &&
      h('progress', { max: 100, value: progress, 'aria-label': 'Uploading photo' }),
    feedback.error && h('p', { role: 'alert', className: 'fan-error' }, feedback.error),
    h(
      'div',
      { className: 'profile-actions' },
      button('Replace photo', pick, 'fan-link', 'Replace'),
      button('Cancel', cancel, 'fan-btn', 'Cancel'),
      h(
        'button',
        { className: 'fan-btn fan-fill', disabled: !!busy, onClick: () => change(save.current) },
        glyph('check'),
        busy ? 'Saving…' : 'Save photo'
      )
    )
  );
}
