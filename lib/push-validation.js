// Browser push endpoints are capability URLs. Never accept an arbitrary HTTP target.
export function validPushEndpoint(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash || value.length > 4096) return false;
    return url.hostname === 'fcm.googleapis.com'
      || url.hostname === 'updates.push.services.mozilla.com'
      || url.hostname.endsWith('.notify.windows.com')
      || url.hostname.endsWith('.push.apple.com');
  } catch { return false; }
}
export function validPushSubscription(subscription) {
  if (!validPushEndpoint(subscription?.endpoint)) return false;
  try {
    const decode = value => {
      if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(value)) return '';
      return atob(value.replaceAll('-','+').replaceAll('_','/'));
    };
    const key=decode(subscription.keys?.p256dh),auth=decode(subscription.keys?.auth);
    return key.length===65 && key.charCodeAt(0)===4 && auth.length===16;
  } catch { return false; }
}
