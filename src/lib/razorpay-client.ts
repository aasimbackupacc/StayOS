"use client";

export const RAZORPAY_CHECKOUT_SCRIPT_URL =
  "https://checkout.razorpay.com/v1/checkout.js";

export type RazorpayPaymentResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

export type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
  };
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>;
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
    };
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

/**
 * Ensures Razorpay's browser checkout script is loaded and `window.Razorpay` is ready.
 */
export function loadRazorpayCheckoutScript(timeoutMs = 10000): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay checkout requires a browser"));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const start = Date.now();
    let settled = false;
    let pollTimer = 0;

    const cleanup = (scriptEl?: HTMLScriptElement) => {
      window.clearInterval(pollTimer);
      if (scriptEl) {
        scriptEl.removeEventListener("load", onLoad);
        scriptEl.removeEventListener("error", onError);
      }
    };

    const fail = (message: string, scriptEl?: HTMLScriptElement) => {
      if (settled) return;
      settled = true;
      razorpayScriptPromise = null;
      cleanup(scriptEl);
      reject(new Error(message));
    };

    const succeed = (scriptEl?: HTMLScriptElement) => {
      if (settled) return;
      settled = true;
      cleanup(scriptEl);
      resolve();
    };

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
    );

    const onLoad = () => {
      if (window.Razorpay) {
        succeed(scriptEl);
      }
    };

    const onError = () => {
      fail("Unable to load Razorpay Checkout script.", scriptEl);
    };

    const scriptEl = existing ?? document.createElement("script");
    scriptEl.addEventListener("load", onLoad);
    scriptEl.addEventListener("error", onError);

    if (!existing) {
      scriptEl.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
      scriptEl.async = true;
      document.body.appendChild(scriptEl);
    }

    // Poll briefly in case an existing <Script> finished loading right before listeners attached.
    pollTimer = window.setInterval(() => {
      if (window.Razorpay) {
        succeed(scriptEl);
      } else if (Date.now() - start >= timeoutMs) {
        fail(
          "Razorpay Checkout took too long to load. Please check your connection and try again.",
          scriptEl
        );
      }
    }, 50);
  });

  return razorpayScriptPromise;
}

export type RazorpayOrderCheckoutParams = {
  planId: string;
  hotelCount: number;
  couponCode?: string;
  mode?: "replace" | "add_logins";
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  themeColor?: string;
  onFreeActivation?: (data: Record<string, unknown>) => void | Promise<void>;
  onPaymentSuccess?: (data: Record<string, unknown>) => void | Promise<void>;
  onDismiss?: () => void;
  onError?: (message: string) => void;
};

/**
 * Creates a server-side Razorpay order and opens the in-page Razorpay Checkout modal.
 */
export async function startRazorpayOrderCheckout({
  planId,
  hotelCount,
  couponCode,
  mode = "replace",
  description,
  prefill,
  themeColor = "#7c9a4d",
  onFreeActivation,
  onPaymentSuccess,
  onDismiss,
  onError,
}: RazorpayOrderCheckoutParams): Promise<
  | { status: "free_activated"; data: Record<string, unknown> }
  | { status: "opened"; data: Record<string, unknown> }
> {
  const orderRes = await fetch("/api/razorpay/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      planId,
      hotelCount,
      couponCode: couponCode || undefined,
      mode,
    }),
  });

  const orderData = (await orderRes.json()) as Record<string, unknown>;
  if (!orderRes.ok) {
    throw new Error(
      typeof orderData.error === "string"
        ? orderData.error
        : "Could not start payment checkout"
    );
  }

  if (orderData.freeActivation) {
    await onFreeActivation?.(orderData);
    return { status: "free_activated", data: orderData };
  }

  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error(
      "Razorpay Checkout is unavailable in this browser. Please disable any script blockers and retry."
    );
  }

  let paymentSubmitted = false;

  const rzp = new window.Razorpay({
    key: String(orderData.keyId ?? ""),
    amount: Number(orderData.amount ?? 0),
    currency: String(orderData.currency ?? "INR"),
    name: "Duocore StayOS",
    description,
    order_id: String(orderData.orderId ?? ""),
    prefill: {
      name:
        prefill?.name ||
        (typeof orderData.userName === "string" ? orderData.userName : undefined),
      email:
        prefill?.email ||
        (typeof orderData.userEmail === "string"
          ? orderData.userEmail
          : undefined),
      contact: prefill?.contact || undefined,
    },
    theme: {
      color: themeColor,
    },
    modal: {
      ondismiss: () => {
        if (!paymentSubmitted) {
          onDismiss?.();
        }
      },
    },
    handler: async (response: RazorpayPaymentResponse) => {
      paymentSubmitted = true;
      try {
        const verifyRes = await fetch("/api/razorpay/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(response),
        });
        const verifyData = (await verifyRes.json()) as Record<string, unknown>;
        if (!verifyRes.ok) {
          throw new Error(
            typeof verifyData.error === "string"
              ? verifyData.error
              : "Payment verification failed"
          );
        }
        await onPaymentSuccess?.(verifyData);
      } catch (err) {
        paymentSubmitted = false;
        onError?.(
          err instanceof Error ? err.message : "Payment verification failed"
        );
      }
    },
  });

  rzp.open();
  return { status: "opened", data: orderData };
}
