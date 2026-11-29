
"use client";

import {
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

type ChatDocument = {
  id: number;
  filename: string;
  content_type: string;
  source: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const welcomeMessage: ChatMessage = {
  role: "assistant",
  content:
    "Hello! I'm the INTRIX assistant. Ask me about registered users or the documents you have uploaded.",
};

// --------------------------------------------------
// BOLD AND CODE FORMATTING
// --------------------------------------------------

function renderFormatting(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*.*?\*\*|`.*?`)/g);

  return tokens.map((token, index) => {
    if (
      token.startsWith("**") &&
      token.endsWith("**")
    ) {
      return (
        <strong key={index}>
          {token.slice(2, -2)}
        </strong>
      );
    }

    if (
      token.startsWith("`") &&
      token.endsWith("`")
    ) {
      return (
        <code
          key={index}
          style={{
            background: "rgba(127,127,127,0.15)",
            padding: "2px 5px",
            borderRadius: "4px",
          }}
        >
          {token.slice(1, -1)}
        </code>
      );
    }

    return token;
  });
}

// --------------------------------------------------
// INLINE FORMATTING AND DOWNLOAD LINKS
// --------------------------------------------------

function renderInline(
  text: string,
  documents: ChatDocument[]
): ReactNode[] {
  const parts: ReactNode[] = [];

  const pattern =
    /(\[([^\]]+)\]\((\/api\/documents\/(\d+)\/download)\)|\*\*.*?\*\*|`[^`]*`)/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(
        <span key={key++}>
          {renderFormatting(
            text.slice(lastIndex, match.index)
          )}
        </span>
      );
    }

    const token = match[0];

    // Only the Download label is clickable.
    if (token.startsWith("[")) {
      const label = match[2];
      const documentId = Number(match[4]);

      const document = documents.find(
        (item) => item.id === documentId
      );

      if (document) {
        parts.push(
          <a
            key={key++}
            href={`/api/documents/${document.id}/download`}
            style={{
              color: "#2563eb",
              textDecoration: "underline",
              fontWeight: 600,
            }}
          >
            {label}
          </a>
        );
      } else {
        parts.push(
          <span key={key++}>{label}</span>
        );
      }
    } else {
      parts.push(
        <span key={key++}>
          {renderFormatting(token)}
        </span>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(
      <span key={key++}>
        {renderFormatting(text.slice(lastIndex))}
      </span>
    );
  }

  return parts;
}

// --------------------------------------------------
// FORMATTED AI MESSAGE
// --------------------------------------------------

function FormattedMessage({
  content,
  documents,
}: {
  content: string;
  documents: ChatDocument[];
}) {
  const lines = content.split("\n");
  const output: ReactNode[] = [];

  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();

    if (!line) {
      index++;
      continue;
    }

    // MARKDOWN TABLES
    if (
      line.startsWith("|") &&
      index + 1 < lines.length &&
      /^\|?[\s|:-]+\|?$/.test(
        lines[index + 1].trim()
      )
    ) {
      const tableLines = [line];

      index += 2;

      while (
        index < lines.length &&
        lines[index].trim().startsWith("|")
      ) {
        tableLines.push(lines[index].trim());
        index++;
      }

      const rows = tableLines.map((row) =>
        row
          .split("|")
          .map((cell) => cell.trim())
          .filter(Boolean)
      );

      output.push(
        <div
          key={`table-${index}`}
          style={{
            overflowX: "auto",
            margin: "12px 0",
          }}
        >
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "14px",
            }}
          >
            <thead>
              <tr>
                {(rows[0] || []).map(
                  (cell, cellIndex) => (
                    <th
                      key={cellIndex}
                      style={{
                        textAlign: "left",
                        padding: "9px",
                        border: "1px solid #d1d5db",
                        background:
                          "rgba(127,127,127,0.10)",
                      }}
                    >
                      {renderInline(cell, documents)}
                    </th>
                  )
                )}
              </tr>
            </thead>

            <tbody>
              {rows.slice(1).map(
                (row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map(
                      (cell, cellIndex) => (
                        <td
                          key={cellIndex}
                          style={{
                            padding: "9px",
                            border: "1px solid #d1d5db",
                            verticalAlign: "top",
                          }}
                        >
                          {renderInline(
                            cell,
                            documents
                          )}
                        </td>
                      )
                    )}
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      );

      continue;
    }

    // HEADINGS
    const headingMatch = line.match(
      /^(#{1,3})\s+(.+)$/
    );

    if (headingMatch) {
      const level = headingMatch[1].length;

      const style = {
        margin: "14px 0 7px",
        fontWeight: 700 as const,
      };

      const heading = renderInline(
        headingMatch[2],
        documents
      );

      if (level === 1) {
        output.push(
          <h2
            key={index}
            style={{
              ...style,
              fontSize: "20px",
            }}
          >
            {heading}
          </h2>
        );
      } else if (level === 2) {
        output.push(
          <h3
            key={index}
            style={{
              ...style,
              fontSize: "17px",
            }}
          >
            {heading}
          </h3>
        );
      } else {
        output.push(
          <h4
            key={index}
            style={{
              ...style,
              fontSize: "15px",
            }}
          >
            {heading}
          </h4>
        );
      }

      index++;
      continue;
    }

    // BULLET LISTS
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = [];

      while (
        index < lines.length &&
        /^[-*]\s+/.test(lines[index].trim())
      ) {
        items.push(
          lines[index]
            .trim()
            .replace(/^[-*]\s+/, "")
        );

        index++;
      }

      output.push(
        <ul
          key={`ul-${index}`}
          style={{
            paddingLeft: "22px",
            margin: "8px 0",
          }}
        >
          {items.map((item, itemIndex) => (
            <li
              key={itemIndex}
              style={{ marginBottom: "5px" }}
            >
              {renderInline(item, documents)}
            </li>
          ))}
        </ul>
      );

      continue;
    }

    // NUMBERED LISTS
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];

      while (
        index < lines.length &&
        /^\d+\.\s+/.test(lines[index].trim())
      ) {
        items.push(
          lines[index]
            .trim()
            .replace(/^\d+\.\s+/, "")
        );

        index++;
      }

      output.push(
        <ol
          key={`ol-${index}`}
          style={{
            paddingLeft: "22px",
            margin: "8px 0",
          }}
        >
          {items.map((item, itemIndex) => (
            <li
              key={itemIndex}
              style={{ marginBottom: "5px" }}
            >
              {renderInline(item, documents)}
            </li>
          ))}
        </ol>
      );

      continue;
    }

    // NORMAL PARAGRAPHS
    output.push(
      <p
        key={index}
        style={{
          margin: "7px 0",
          lineHeight: 1.6,
          whiteSpace: "pre-wrap",
        }}
      >
        {renderInline(line, documents)}
      </p>
    );

    index++;
  }

  return <div>{output}</div>;
}

// --------------------------------------------------
// CHAT PAGE
// --------------------------------------------------

export default function ChatPage() {
  const [question, setQuestion] = useState("");

  const [messages, setMessages] = useState<ChatMessage[]>([
    welcomeMessage,
  ]);

  const [busy, setBusy] = useState(false);

  const [documents, setDocuments] = useState<
    ChatDocument[]
  >([]);

  const [documentsLoading, setDocumentsLoading] =
    useState(true);

  // ------------------------------------------------
  // LOAD DOCUMENTS IN THE BACKGROUND
  // ------------------------------------------------

  async function fetchDocuments(): Promise<ChatDocument[]> {
    const response = await fetch("/api/documents", {
      method: "GET",
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("Unable to load documents.");
    }

    const result = await response.json();

    const loadedDocuments: ChatDocument[] =
      Array.isArray(result.documents)
        ? result.documents
        : [];

    setDocuments(loadedDocuments);

    return loadedDocuments;
  }

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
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
          setDocuments(
            Array.isArray(result.documents)
              ? result.documents
              : []
          );
        }
      } catch (error) {
        console.error(
          "Document list error:",
          error
        );
      } finally {
        if (!cancelled) {
          setDocumentsLoading(false);
        }
      }
    }

    loadDocuments();

    return () => {
      cancelled = true;
    };
  }, []);

  // ------------------------------------------------
  // CLEAR CHAT
  // ------------------------------------------------

  function clearChat() {
    if (busy) return;

    setMessages([welcomeMessage]);
    setQuestion("");
  }

  // ------------------------------------------------
  // RESOLVE FIRST, SECOND, THIRD FILE REFERENCES
  // ------------------------------------------------

  function resolveDocumentReference(
    questionText: string,
    documentList: ChatDocument[]
  ): string {
    const ordinalPatterns = [
      {
        pattern: /\b(first|1st)\s+(one|file|document)\b/i,
        number: 1,
      },
      {
        pattern: /\b(second|2nd)\s+(one|file|document)\b/i,
        number: 2,
      },
      {
        pattern: /\b(third|3rd)\s+(one|file|document)\b/i,
        number: 3,
      },
      {
        pattern: /\b(fourth|4th)\s+(one|file|document)\b/i,
        number: 4,
      },
      {
        pattern: /\b(fifth|5th)\s+(one|file|document)\b/i,
        number: 5,
      },
    ];

    const match = ordinalPatterns.find(
      (item) => item.pattern.test(questionText)
    );

    if (!match) return questionText;

    const previousAssistantMessage = [...messages]
      .reverse()
      .find(
        (message) => message.role === "assistant"
      );

    if (!previousAssistantMessage) {
      return questionText;
    }

    const matches: {
      filename: string;
      position: number;
    }[] = [];

    for (const document of documentList) {
      const position =
        previousAssistantMessage.content
          .toLowerCase()
          .indexOf(document.filename.toLowerCase());

      if (position !== -1) {
        matches.push({
          filename: document.filename,
          position,
        });
      }
    }

    matches.sort(
      (a, b) => a.position - b.position
    );

    const selected = matches[match.number - 1];

    if (!selected) return questionText;

    const ordinal = [
      "",
      "first",
      "second",
      "third",
      "fourth",
      "fifth",
    ][match.number];

    return (
      `${questionText}\n\n` +
      `IMPORTANT: The user is referring to the ${ordinal} file listed in your previous reply. ` +
      `The exact filename is "${selected.filename}". ` +
      `Use this exact document. Do not choose another file.`
    );
  }

  // ------------------------------------------------
  // SUBMIT QUESTION
  // ------------------------------------------------

  async function submit(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    const text = question.trim();

    // Document loading no longer blocks chat.
    if (!text || busy) return;

    setMessages((current) => [
      ...current,
      {
        role: "user",
        content: text,
      },
    ]);

    setQuestion("");
    setBusy(true);

    try {
      let currentDocuments = documents;

      // If the initial document list is still loading,
      // fetch it before resolving ordinal references.
      if (documentsLoading) {
        try {
          currentDocuments = await fetchDocuments();
        } catch (error) {
          console.error(
            "Document loading during chat:",
            error
          );
        }
      }

      const resolvedQuestion =
        resolveDocumentReference(
          text,
          currentDocuments
        );

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: resolvedQuestion,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setMessages((current) => [
          ...current,
          {
            role: "assistant",
            content:
              result.error ||
              "Sorry, something went wrong.",
          },
        ]);

        return;
      }

      // Refresh document metadata after the answer.
      try {
        await fetchDocuments();
      } catch (error) {
        console.error(
          "Document refresh error:",
          error
        );
      }

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            result.answer ||
            "I couldn't generate an answer.",
        },
      ]);
    } catch (error) {
      console.error(
        "Chat request error:",
        error
      );

      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            "Unable to connect. Please try again.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  // ------------------------------------------------
  // PAGE UI
  // ------------------------------------------------

  return (
    <div className="page-container">
      <div className="page-heading">
        <p className="eyebrow">
          INTELLIGENT ASSISTANT
        </p>

        <h1>INTRIX AI Chatbot</h1>

        <p className="muted">
          Ask questions about registered users and your uploaded documents.
        </p>
      </div>

      <section className="chat-card">
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            padding: "12px 16px",
          }}
        >
          <button
            type="button"
            onClick={clearChat}
            disabled={
              busy || messages.length === 1
            }
            style={{
              padding: "8px 14px",
              borderRadius: "8px",
              border: "1px solid #d1d5db",
              background: "transparent",
              cursor:
                busy || messages.length === 1
                  ? "not-allowed"
                  : "pointer",
              opacity:
                busy || messages.length === 1
                  ? 0.5
                  : 1,
            }}
          >
            Clear Chat
          </button>
        </div>

        <div className="chat-messages">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`chat-message ${message.role}`}
            >
              <span className="chat-sender">
                {message.role === "user"
                  ? "You"
                  : "INTRIX Assistant"}
              </span>

              <FormattedMessage
                content={message.content}
                documents={documents}
              />
            </div>
          ))}

          {busy && (
            <div className="chat-message assistant">
              <span className="chat-sender">
                INTRIX Assistant
              </span>

              <p>Searching...</p>
            </div>
          )}
        </div>

        <form
          className="chat-form"
          onSubmit={submit}
        >
          <input
            value={question}
            onChange={(e) =>
              setQuestion(e.target.value)
            }
            placeholder="Ask about registered users or your uploaded documents..."
            disabled={busy}
          />

          <button
            type="submit"
            disabled={busy || !question.trim()}
          >
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
