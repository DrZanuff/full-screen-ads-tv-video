// The originally suggested Google sample URLs returned HTTP 403 when tested.
export const playlist = [
  { id: 'video-1', title: 'Sample clip · 5 seconds', url: 'https://samplelib.com/lib/preview/mp4/sample-5s.mp4' },
  { id: 'video-2', title: 'Sample clip · 10 seconds', url: 'https://samplelib.com/lib/preview/mp4/sample-10s.mp4' },
  { id: 'video-3', title: 'Sample clip · 15 seconds', url: 'https://samplelib.com/lib/preview/mp4/sample-15s.mp4' },
];
export type Video = typeof playlist[number];
