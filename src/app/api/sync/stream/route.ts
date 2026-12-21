import { getErrorStatusAndMessage, getRequiredSessionContext } from "@/lib/auth";
import { subscribeOrgEvents, type SyncEventPayload } from "@/lib/realtime";

export async function GET(req: Request) {
  try {
    const ctx = await getRequiredSessionContext();
    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let closed = false;

        const send = (eventName: string, data: unknown) => {
          if (closed) return;
          try {
            controller.enqueue(
              encoder.encode(
                `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`
              )
            );
          } catch {
            closed = true;
          }
        };

        send("connected", {
          role: ctx.role,
          hotelId: ctx.hotelId,
          timestamp: Date.now(),
        });

        const unsubscribe = subscribeOrgEvents(
          ctx.organizationId,
          (payload: SyncEventPayload) => {
            // Non-admin logins only receive events for their assigned hotel.
            if (ctx.role !== "ORG_ADMIN") {
              if (!ctx.hotelId || payload.hotelId !== ctx.hotelId) {
                return;
              }
            }
            send("sync", payload);
          }
        );

        const heartbeat = setInterval(() => {
          send("ping", { timestamp: Date.now() });
        }, 20000);

        const cleanup = () => {
          if (closed) return;
          closed = true;
          clearInterval(heartbeat);
          unsubscribe();
          try {
            controller.close();
          } catch {
            // already closed
          }
        };

        req.signal.addEventListener("abort", cleanup);
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    const { status, error } = getErrorStatusAndMessage(
      err,
      "Failed to open sync stream"
    );
    return new Response(JSON.stringify({ error }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }
}
