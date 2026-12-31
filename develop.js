/* The darkroom: develops full-size photos away from the page, so the
 * viewfinder and controls never stall while a photo is processed. */
importScripts('film.js');

self.onmessage = async ({ data }) => {
  if (data.warm) { try { Film.developer().prog.use(); } catch (e) {} return; }     // get the shader ready before the first shot
  const { job } = data;
  try {
    if (!job.bmp) job.bmp = await createImageBitmap(job.raw, { imageOrientation: 'from-image' });
    /* turn the photo the same way up as the viewfinder, if the camera didn't */
    if (job.turn && (job.bmp.height > job.bmp.width) !== job.turn.portrait) job.rot = job.turn.rot;
    const size = Math.max(job.bmp.width, job.bmp.height);
    const blob = await Film.develop(job);
    self.postMessage({ id: job.key, blob, size });
  } catch (e) {
    self.postMessage({ id: job.key, error: String(e && e.message || e) });
  }
};
