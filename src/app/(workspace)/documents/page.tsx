
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type UserDocument = {
  id: number;
  filename: string;
  content_type: string;
  source: string;
  created_at: string | null;
  size: number;
};

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_TOTAL_SIZE = 100 * 1024 * 1024;
const DOCUMENTS_PER_PAGE = 10;

const ALLOWED_EXTENSIONS = [
  ".pdf", ".doc", ".docx", ".xls", ".xlsx",
  ".jpg", ".jpeg", ".png", ".txt", ".csv",
];

export default function DocumentsPage() {
  const [documents, setDocuments] = useState<UserDocument[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deletingMany, setDeletingMany] = useState(false);
  const [downloadingMany, setDownloadingMany] = useState(false);

  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadDocuments() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/documents", {
        method: "GET",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load documents.");
      }

      const loadedDocuments: UserDocument[] = result.documents || [];

      loadedDocuments.sort((a, b) => {
        const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
        return dateB - dateA;
      });

      setDocuments(loadedDocuments);
      setSelectedIds([]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load documents."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  const filteredDocuments = useMemo(() => {
    return documents.filter((document) =>
      document.filename.toLowerCase().includes(search.trim().toLowerCase())
    );
  }, [documents, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDocuments.length / DOCUMENTS_PER_PAGE)
  );

  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * DOCUMENTS_PER_PAGE;

  const paginatedDocuments = filteredDocuments.slice(
    startIndex,
    startIndex + DOCUMENTS_PER_PAGE
  );

  const currentPageIds = paginatedDocuments.map((document) => document.id);

  const allCurrentPageSelected =
    currentPageIds.length > 0 &&
    currentPageIds.every((id) => selectedIds.includes(id));

  function handleSearch(value: string) {
    setSearch(value);
    setCurrentPage(1);
    setSelectedIds([]);
  }

  function toggleDocumentSelection(id: number) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id]
    );
  }

  function toggleSelectAll() {
    if (allCurrentPageSelected) {
      setSelectedIds((current) =>
        current.filter((id) => !currentPageIds.includes(id))
      );
    } else {
      setSelectedIds((current) =>
        Array.from(new Set([...current, ...currentPageIds]))
      );
    }
  }

  function handleFileSelection(fileList: FileList | null) {
    const chosen = Array.from(fileList || []);

    setStatus("");
    setError("");

    if (chosen.length > MAX_FILES) {
      setError("You can upload a maximum of 10 files per upload.");
      setSelectedFiles([]);
      return;
    }

    for (const file of chosen) {
      const extension =
        "." + (file.name.split(".").pop() || "").toLowerCase();

      if (!ALLOWED_EXTENSIONS.includes(extension)) {
        setError(`File type not allowed: ${file.name}`);
        setSelectedFiles([]);
        return;
      }

      if (file.size > MAX_FILE_SIZE) {
        setError(`${file.name} exceeds the 10 MB limit.`);
        setSelectedFiles([]);
        return;
      }

      if (file.size === 0) {
        setError(`${file.name} is empty.`);
        setSelectedFiles([]);
        return;
      }
    }

    const totalSize = chosen.reduce(
      (total, file) => total + file.size,
      0
    );

    if (totalSize > MAX_TOTAL_SIZE) {
      setError("Total file size cannot exceed 100 MB.");
      setSelectedFiles([]);
      return;
    }

    setSelectedFiles(chosen);
  }

  function removeSelectedFile(index: number) {
    setSelectedFiles((current) =>
      current.filter((_, fileIndex) => fileIndex !== index)
    );
    setError("");
  }

  async function uploadDocuments() {
    if (selectedFiles.length === 0 || uploading) return;

    setUploading(true);
    setError("");
    setStatus("");

    try {
      const formData = new FormData();

      selectedFiles.forEach((file) => {
        formData.append("files", file);
      });

      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || result.error || "Document upload failed."
        );
      }

      setStatus("Documents uploaded successfully!");
      setSelectedFiles([]);

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

      setSearch("");
      setCurrentPage(1);

      await loadDocuments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to upload documents."
      );
    } finally {
      setUploading(false);
    }
  }

  async function downloadDocument(document: UserDocument) {
    setError("");
    setStatus("");

    try {
      const response = await fetch(
        `/api/documents/${document.id}/download`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      if (!response.ok) {
        const result = await response.json();
        throw new Error(
          result.detail || result.error || "Download failed."
        );
      }

      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);

      const link = window.document.createElement("a");
      link.href = downloadUrl;
      link.download = document.filename;

      window.document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to download document."
      );
    }
  }

  async function downloadSelectedDocuments() {
    if (selectedIds.length === 0 || downloadingMany) return;

    const confirmed = window.confirm(
      `Download all ${selectedIds.length} selected document(s)?`
    );

    if (!confirmed) return;

    setDownloadingMany(true);
    setError("");
    setStatus("");

    let successful = 0;
    const failed: string[] = [];

    try {
      const selectedDocuments = documents.filter((document) =>
        selectedIds.includes(document.id)
      );

      for (const document of selectedDocuments) {
        try {
          const response = await fetch(
            `/api/documents/${document.id}/download`,
            {
              method: "GET",
              cache: "no-store",
            }
          );

          if (!response.ok) {
            failed.push(document.filename);
            continue;
          }

          const blob = await response.blob();
          const downloadUrl = URL.createObjectURL(blob);

          const link = window.document.createElement("a");
          link.href = downloadUrl;
          link.download = document.filename;

          window.document.body.appendChild(link);
          link.click();
          link.remove();

          window.setTimeout(
            () => URL.revokeObjectURL(downloadUrl),
            1000
          );

          successful++;
        } catch {
          failed.push(document.filename);
        }
      }

      if (failed.length === 0) {
        setStatus(`Successfully downloaded ${successful} document(s).`);
      } else {
        setError(
          `${successful} downloaded. ${failed.length} failed: ${failed.join(", ")}`
        );
      }
    } finally {
      setDownloadingMany(false);
    }
  }

  async function deleteDocument(document: UserDocument) {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${document.filename}"?`
    );

    if (!confirmed || deletingId !== null || deletingMany || downloadingMany) {
      return;
    }

    setDeletingId(document.id);
    setError("");
    setStatus("");

    try {
      const response = await fetch(`/api/documents/${document.id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || result.error || "Unable to delete document."
        );
      }

      setStatus("Document deleted successfully.");
      await loadDocuments();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete document."
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function deleteSelectedDocuments() {
    if (
      selectedIds.length === 0 ||
      deletingMany ||
      deletingId !== null ||
      downloadingMany
    ) {
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to permanently delete ${selectedIds.length} selected document(s)? This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingMany(true);
    setError("");
    setStatus("");

    let successful = 0;
    const failed: number[] = [];

    try {
      for (const id of selectedIds) {
        try {
          const response = await fetch(`/api/documents/${id}`, {
            method: "DELETE",
          });

          if (!response.ok) {
            failed.push(id);
          } else {
            successful++;
          }
        } catch {
          failed.push(id);
        }
      }

      await loadDocuments();

      if (failed.length === 0) {
        setStatus(`Successfully deleted ${successful} document(s).`);
      } else {
        setError(
          `${successful} document(s) deleted. ${failed.length} could not be deleted. Refresh and try again.`
        );
      }
    } finally {
      setDeletingMany(false);
    }
  }

  function formatSize(bytes: number) {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function formatDate(date: string | null) {
    if (!date) return "Unknown date";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  const controlsDisabled =
    deletingId !== null || deletingMany || downloadingMany;

  return (
    <div className="page-container">
      <div className="page-heading">
        <p className="eyebrow">PERSONAL STORAGE</p>
        <h1>My Documents</h1>
        <p className="muted">
          Manage your uploaded documents securely in one place.
          Only you can access your documents.
        </p>
      </div>

      <section className="contact-card">
        <h2>Upload Documents</h2>

        <label htmlFor="document-files">
          Select your documents
        </label>

        <input
          ref={fileInputRef}
          id="document-files"
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt,.csv"
          onChange={(event) => handleFileSelection(event.target.files)}
          disabled={uploading}
        />

        <p className="muted">
          PDF, DOC, DOCX, XLS, XLSX, JPG, JPEG, PNG, TXT and CSV.
          Maximum 10 files per upload, 10 MB each and 100 MB combined.
        </p>

        {selectedFiles.length > 0 && (
          <div>
            <h3>Selected Files</h3>

            <ul>
              {selectedFiles.map((file, index) => (
                <li key={`${file.name}-${index}`}>
                  {file.name} — {formatSize(file.size)}

                  <button
                    type="button"
                    onClick={() => removeSelectedFile(index)}
                    disabled={uploading}
                    aria-label={`Remove ${file.name}`}
                    title="Remove file"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={uploadDocuments}
              disabled={uploading}
            >
              {uploading ? "Uploading..." : "Upload Documents"}
            </button>
          </div>
        )}
      </section>

      {error && (
        <p className="notice" role="alert">
          {error}
        </p>
      )}

      {status && (
        <p className="notice" role="status">
          {status}
        </p>
      )}

      <section className="contact-card">
        <h2>Your Uploaded Documents</h2>

        <p className="muted">
          Documents submitted through Contact Us and documents uploaded
          here appear in this section.
        </p>

        {loading ? (
          <p>Loading your documents...</p>
        ) : documents.length === 0 ? (
          <p>No documents uploaded yet.</p>
        ) : (
          <div>
            <p>
              Total documents: <strong>{documents.length}</strong>
            </p>

            <div style={{ margin: "20px 0" }}>
              <label
                htmlFor="document-search"
                style={{ display: "block", marginBottom: "8px" }}
              >
                Search documents
              </label>

              <input
                id="document-search"
                type="search"
                placeholder="Search by filename..."
                value={search}
                onChange={(event) => handleSearch(event.target.value)}
                style={{
                  display: "block",
                  width: "100%",
                  maxWidth: "100%",
                  boxSizing: "border-box",
                  padding: "12px",
                }}
              />
            </div>

            <p className="muted">
              Showing {filteredDocuments.length === 0 ? 0 : startIndex + 1}
              {"–"}
              {Math.min(
                startIndex + DOCUMENTS_PER_PAGE,
                filteredDocuments.length
              )}{" "}
              of {filteredDocuments.length} matching documents
            </p>

            {filteredDocuments.length === 0 ? (
              <p>No documents match your search.</p>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    flexWrap: "wrap",
                    padding: "14px 0",
                  }}
                >
                  <label
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "9px",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={allCurrentPageSelected}
                      onChange={toggleSelectAll}
                      disabled={controlsDisabled}
                    />
                    Select all on this page
                  </label>

                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={downloadSelectedDocuments}
                      disabled={selectedIds.length === 0 || controlsDisabled}
                    >
                      {downloadingMany
                        ? "Downloading..."
                        : `Download Selected (${selectedIds.length})`}
                    </button>

                    <button
                      type="button"
                      onClick={deleteSelectedDocuments}
                      disabled={selectedIds.length === 0 || controlsDisabled}
                    >
                      {deletingMany
                        ? "Deleting..."
                        : `Delete Selected (${selectedIds.length})`}
                    </button>
                  </div>
                </div>

                {paginatedDocuments.map((document) => (
                  <div
                    key={document.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "24px minmax(0, 1fr) auto",
                      alignItems: "center",
                      columnGap: "12px",
                      rowGap: "12px",
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "16px 0",
                      borderBottom: "1px solid #e7e9f0",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(document.id)}
                      onChange={() => toggleDocumentSelection(document.id)}
                      disabled={controlsDisabled}
                      aria-label={`Select ${document.filename}`}
                    />

                    <div
                      style={{
                        minWidth: 0,
                        overflow: "hidden",
                      }}
                    >
                      <strong
                        style={{
                          display: "block",
                          overflowWrap: "anywhere",
                          wordBreak: "normal",
                          lineHeight: 1.5,
                        }}
                      >
                        {document.filename}
                      </strong>

                      <p className="muted" style={{ margin: "5px 0" }}>
                        {formatSize(document.size)} ·{" "}
                        {formatDate(document.created_at)}
                      </p>

                      <p className="muted" style={{ margin: 0 }}>
                        Source:{" "}
                        {document.source === "contact"
                          ? "Contact Us"
                          : "Documents"}
                      </p>
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "flex-end",
                        gap: "8px",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => downloadDocument(document)}
                        disabled={controlsDisabled}
                      >
                        Download
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteDocument(document)}
                        disabled={controlsDisabled}
                      >
                        {deletingId === document.id ? "Deleting..." : "Delete"}
                      </button>
                    </div>
                  </div>
                ))}

                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    gap: "16px",
                    flexWrap: "wrap",
                    padding: "24px 0",
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((page) => Math.max(1, page - 1))
                    }
                    disabled={safePage === 1 || controlsDisabled}
                  >
                    Previous
                  </button>

                  <span>
                    Page <strong>{safePage}</strong> of{" "}
                    <strong>{totalPages}</strong>
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setCurrentPage((page) =>
                        Math.min(totalPages, page + 1)
                      )
                    }
                    disabled={safePage === totalPages || controlsDisabled}
                  >
                    Next
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={loadDocuments}
          disabled={loading || controlsDisabled}
        >
          Refresh Documents
        </button>
      </section>
    </div>
  );
}
