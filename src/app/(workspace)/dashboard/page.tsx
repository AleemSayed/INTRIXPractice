
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function DashboardPage() {
  const [documentCount, setDocumentCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadDocumentCount() {
      try {
        const response = await fetch("/api/documents", {
          method: "GET",
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error("Unable to load documents.");
        }

        const result = await response.json();

        if (!cancelled) {
          setDocumentCount(
            Array.isArray(result.documents)
              ? result.documents.length
              : 0
          );
        }
      } catch (error) {
        console.error("Dashboard document count error:", error);

        if (!cancelled) {
          setDocumentCount(null);
        }
      }
    }

    loadDocumentCount();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="page-container">
      <div className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>Welcome to INTRIX</h1>
          <p className="muted">
            Your workspace is ready. Choose where you want to go.
          </p>
        </div>
      </div>

      <div className="dashboard-grid">
        <Link href="/users" className="dashboard-card">
          <span className="card-icon">01</span>
          <h2>Registered Users</h2>
          <p>View the registered users directory.</p>
          <span className="card-link">Explore users →</span>
        </Link>

        <Link href="/contact" className="dashboard-card">
          <span className="card-icon">02</span>
          <h2>Contact Us</h2>
          <p>Send a message to the INTRIX team.</p>
          <span className="card-link">Open contact form →</span>
        </Link>

        <Link href="/documents" className="dashboard-card">
          <span className="card-icon">03</span>
          <h2>Documents</h2>
          <p>
            {documentCount === null
              ? "Manage and access your uploaded documents."
              : `${documentCount} documents uploaded to your workspace.`}
          </p>
          <span className="card-link">View documents →</span>
        </Link>

        <Link href="/chat" className="dashboard-card">
          <span className="card-icon">04</span>
          <h2>AI Chatbot</h2>
          <p>
            Ask questions about registered users and your uploaded documents.
          </p>
          <span className="card-link">Start chatting →</span>
        </Link>
      </div>
    </div>
  );
}
