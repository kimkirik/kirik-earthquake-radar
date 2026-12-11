import earthquakeWorker from "@/lib/earthquake-worker.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function forwardRequest(request) {
  return earthquakeWorker.fetch(request);
}

export {
  forwardRequest as GET,
  forwardRequest as HEAD,
  forwardRequest as POST,
};
