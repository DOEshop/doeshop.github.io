export function shopDevice() {
  const ua = navigator.userAgent;
  const mobile = navigator.userAgentData?.mobile || /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return mobile ? 'mobile' : /Windows NT|Macintosh|CrOS|X11|Linux x86_64/i.test(ua) ? 'pc' : 'unknown';
}
