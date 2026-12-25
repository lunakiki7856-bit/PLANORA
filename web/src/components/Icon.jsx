const PATHS = {
  home: 'M4 11.5 12 4l8 7.5M6 10v9h4v-5h4v5h4v-9',
  plans: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  zuri: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  universe: 'M12 12m-3.5 0a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0M3 15c0-3 4-5.5 9-5.5s9 2.5 9 5.5-4 4-9 4M5 5l.6 1.4L7 7l-1.4.6L5 9l-.6-1.4L3 7l1.4-.6z',
  progress: 'M5 20V11M12 20V5M19 20v-6',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5',
  plus: 'M12 5v14M5 12h14',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  back: 'M15 5l-7 7 7 7',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  archive: 'M4 7h16v3H4zM6 10v9h12v-9M10 14h4',
  send: 'M4 12l16-8-6 16-3-7z',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.2 1 2 2 2 0-3-1-5 1-8z',
  star: 'M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5L12 16.3 7 19l1.1-5.5L4 9.7 9.6 9z',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  focus: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8.5V12l2.5 2.5M10 2.5h4',
  savings: 'M4 7.5c0-1.4 3.6-2.5 8-2.5s8 1.1 8 2.5-3.6 2.5-8 2.5-8-1.1-8-2.5zM4 7.5v4c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-4M4 11.5v4c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-4',
  memories: 'M4 6h16v12H4zM4 15.5l4.5-4.5 4 4 3-3 4.5 4.5M15.5 9.5h.01',
  camera: 'M4 8h3l1.5-2h7L17 8h3v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z',
  dreams: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  letters: 'M4 6h16v12H4zM4.5 7l7.5 6 7.5-6',
  premium: 'M4 18h16M5 18l-1-9 5 4 3-6 3 6 5-4-1 9',
  close: 'M6 6l12 12M18 6L6 18',
  pause: 'M9 6v12M15 6v12',
  play: 'M8 5l11 7-11 7z',
  skip: 'M5 5l9 7-9 7zM18 5v14',
  calendar: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  chevron: 'M9 5l7 7-7 7',
  minus: 'M5 12h14',
  sound: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6',
};

export default function Icon({ name, className = 'icon', ...rest }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}
