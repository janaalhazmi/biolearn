"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0 }}>
        <div style={{ textAlign: "center" }}>
          <h1>BioLearn is having trouble</h1>
          <p>Please try again in a moment.</p>
          <button onClick={reset} style={{ padding: "8px 16px", borderRadius: 10 }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
