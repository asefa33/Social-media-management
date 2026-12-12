"use client";

import { useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";

function OAuthCallbackContent() {
  const searchParams = useSearchParams();

  useEffect(() => {
    // Get success or error from URL params
    const success = searchParams.get("success");
    const error = searchParams.get("error");
    const account = searchParams.get("account");

    if (window.opener) {
      // Send message to parent window
      if (success) {
        window.opener.postMessage(
          {
            type: "oauth-success",
            platform: success,
            account: account || "connected",
          },
          window.location.origin
        );
      } else if (error) {
        window.opener.postMessage(
          {
            type: "oauth-error",
            message: decodeURIComponent(error),
          },
          window.location.origin
        );
      }

      // Close popup after sending message
      setTimeout(() => {
        window.close();
      }, 100);
    } else {
      // Fallback: redirect to dashboard if not in popup
      if (success) {
        window.location.href = "/?oauth=success&platform=" + success;
      } else {
        window.location.href = "/?oauth=error&message=" + (error || "unknown");
      }
    }
  }, [searchParams]);

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500 mx-auto mb-4"></div>
        <p className="text-gray-400">Processing authorization...</p>
      </div>
    </div>
  );
}

export default function OAuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-900 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-purple-500 mx-auto mb-4"></div>
            <p className="text-gray-400">Loading...</p>
          </div>
        </div>
      }
    >
      <OAuthCallbackContent />
    </Suspense>
  );
}
