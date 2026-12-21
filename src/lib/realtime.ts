import { EventEmitter } from "events";

export type SyncEventPayload = {
  type:
    | "checkin:created"
    | "booking:updated"
    | "charge:added"
    | "checkout:completed"
    | "room:updated"
    | "room:created"
    | "hotel:created"
    | "hotel:updated"
    | "hotel:deleted"
    | "team:updated";
  organizationId: string;
  hotelId: string | null;
  timestamp: number;
};

const globalForRealtime = globalThis as unknown as {
  stayosBus: EventEmitter | undefined;
};

const bus =
  globalForRealtime.stayosBus ??
  (() => {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    return emitter;
  })();

if (process.env.NODE_ENV !== "production") {
  globalForRealtime.stayosBus = bus;
}

function getOrgChannel(organizationId: string) {
  return `org:${organizationId}`;
}

export function publishOrgEvent(
  organizationId: string,
  hotelId: string | null,
  type: SyncEventPayload["type"]
) {
  const payload: SyncEventPayload = {
    type,
    organizationId,
    hotelId,
    timestamp: Date.now(),
  };
  bus.emit(getOrgChannel(organizationId), payload);
}

export function subscribeOrgEvents(
  organizationId: string,
  listener: (payload: SyncEventPayload) => void
): () => void {
  const channel = getOrgChannel(organizationId);
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
