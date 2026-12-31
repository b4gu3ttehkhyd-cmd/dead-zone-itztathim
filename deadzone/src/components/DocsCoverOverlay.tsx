import React, { useEffect, useRef, useState } from 'react';

interface DocsCoverOverlayProps {
  visible: boolean;
  onClose?: () => void;
}

export const DocsCoverOverlay: React.FC<DocsCoverOverlayProps> = ({ visible, onClose }) => {
  const [docTitle, setDocTitle] = useState('Untitled document');
  const [starred, setStarred] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState(11);
  const [activeOutline, setActiveOutline] = useState('Tab 1');
  const paperRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const prevTitleRef = useRef<string>('');
  const lastIconTapRef = useRef<number>(0);

  const handleDocsIconTap = () => {
    const now = Date.now();
    if (now - lastIconTapRef.current <= 500) {
      lastIconTapRef.current = 0;
      onClose?.();
    } else {
      lastIconTapRef.current = now;
    }
  };

  useEffect(() => {
    if (visible) {
      if (!prevTitleRef.current) {
        prevTitleRef.current = document.title || 'Untitled document - Google Docs';
      }
      document.title = `${docTitle.trim() || 'Untitled document'} - Google Docs`;
    } else if (prevTitleRef.current) {
      document.title = prevTitleRef.current;
      prevTitleRef.current = '';
    }
  }, [visible, docTitle]);

  useEffect(() => {
    return () => {
      if (prevTitleRef.current) {
        document.title = prevTitleRef.current;
      }
    };
  }, []);

  const execFormat = (cmd: string) => {
    paperRef.current?.focus();
    try {
      document.execCommand(cmd, false);
    } catch {
      // Ignore unsupported execCommand environments
    }
  };

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col overflow-hidden bg-[#f9fbfd] text-[#1f1f1f] select-none"
      style={{ fontFamily: 'Roboto, Arial, sans-serif' }}
    >
      {/* 1. Top Header Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 bg-[#f9fbfd] px-3 pt-2 pb-1 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {/* Document Icon (Double-tap/click to return to game on mobile/touch) */}
          <svg
            width="36"
            height="36"
            viewBox="0 0 36 36"
            onClick={handleDocsIconTap}
            className="shrink-0 cursor-pointer"
          >
            <path fill="#2684fc" d="M22 2H8C6.9 2 6 2.9 6 4v28c0 1.1.9 2 2 2h20c1.1 0 2-.9 2-2V10l-8-8z" />
            <path fill="#0066da" d="M22 2v8h8l-8-8z" />
            <path fill="#ffffff" d="M11 16h14v2H11zm0 4h14v2H11zm0 4h10v2H11z" />
          </svg>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                aria-label="Document title"
                className="min-w-0 w-full max-w-[240px] rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[18px] font-normal text-[#1f1f1f] outline-none hover:border-[#747775] focus:border-[#1a73e8] focus:bg-white sm:w-60"
              />
              <button
                type="button"
                title="Star"
                onClick={() => setStarred((s) => !s)}
                className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[#e8eaed] sm:inline-flex"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill={starred ? '#fbbc04' : '#444746'}>
                  {starred ? (
                    <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z" />
                  ) : (
                    <path d="M22 9.24l-7.19-.62L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.63-7.03L22 9.24zM12 15.4l-3.76 2.27 1-4.28-3.32-2.88 4.38-.38L12 6.1l1.71 4.04 4.38.38-3.32 2.88 1 4.28L12 15.4z" />
                  )}
                </svg>
              </button>
              <button
                type="button"
                title="Move"
                className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[#e8eaed] sm:inline-flex"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="#444746">
                  <path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z" />
                </svg>
              </button>
              <button
                type="button"
                title="Saved to Drive"
                className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[#e8eaed] sm:inline-flex"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="#444746">
                  <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM10 17l-3.5-3.5 1.41-1.41L10 14.17l5.59-5.59L17 10l-7 7z" />
                </svg>
              </button>
            </div>

            <div className="mt-0.5 flex flex-wrap items-center gap-0.5 pl-0.5">
              {['File', 'Edit', 'View', 'Insert', 'Format', 'Tools', 'Extensions', 'Help'].map((item) => (
                <button
                  key={item}
                  type="button"
                  className="cursor-pointer rounded px-2 py-0.5 text-[14px] font-normal text-[#1f1f1f] hover:bg-[#e8eaed]"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Top Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            title="Last edit was 2 minutes ago"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed] sm:inline-flex"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#444746">
              <path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z" />
            </svg>
          </button>
          <button
            type="button"
            title="Open comment history"
            className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed] sm:inline-flex"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#444746">
              <path d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12z" />
            </svg>
          </button>
          <button
            type="button"
            title="Join a call here or present this tab"
            className="hidden h-9 cursor-pointer items-center gap-1 rounded-full px-2.5 hover:bg-[#e8eaed] md:inline-flex"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#444746">
              <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z" />
            </svg>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#444746">
              <path d="M7 10l5 5 5-5z" />
            </svg>
          </button>
          <button
            type="button"
            className="ml-0.5 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#c2e7ff] px-3 py-2 text-[14px] font-medium text-[#001d35] hover:bg-[#b0dfff] sm:ml-1 sm:gap-2 sm:px-5"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#001d35">
              <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
            </svg>
            <span className="hidden sm:inline">Share</span>
          </button>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Google Account (Return to Game)"
            title="Google Account"
            className="ml-0.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#1a73e8] text-[14px] font-medium text-white hover:bg-[#1765cc] active:scale-95 sm:ml-1"
          >
            S
          </button>
        </div>
      </div>

      {/* 2. Rounded Formatting Toolbar */}
      <div className="mx-4 mt-1 mb-1.5 flex shrink-0 items-center gap-0.5 overflow-x-auto rounded-3xl bg-[#edf2fa] px-3 py-1">
        <button
          type="button"
          title="Search the menus"
          className="inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded px-1.5 text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
          </svg>
        </button>
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          onClick={() => execFormat('undo')}
          className="inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded px-1.5 text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" />
          </svg>
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Y)"
          onClick={() => execFormat('redo')}
          className="inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded px-1.5 text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z" />
          </svg>
        </button>
        <button
          type="button"
          title="Print (Ctrl+P)"
          onClick={() => window.print()}
          className="inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded px-1.5 text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z" />
          </svg>
        </button>
        <button
          type="button"
          title="Spelling and grammar check"
          className="inline-flex h-7 min-w-7 cursor-pointer items-center justify-center rounded px-1.5 text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M12.45 16h2.09L9.43 3H7.57L2.46 16h2.09l1.12-3h5.64l1.14 3zm-6.02-5L8.5 5.48 10.57 11H6.43zm15.16.59l-8.09 8.09L9.83 16l-1.41 1.41 5.09 5.09L23 13l-1.41-1.41z" />
          </svg>
        </button>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <select
          aria-label="Zoom"
          value={zoom}
          onChange={(e) => setZoom(Number(e.target.value))}
          className="cursor-pointer rounded bg-transparent px-1 py-0.5 text-[13px] text-[#444746] outline-none hover:bg-[#dce3ee]"
        >
          <option value={0.75}>75%</option>
          <option value={0.9}>90%</option>
          <option value={1}>100%</option>
          <option value={1.25}>125%</option>
        </select>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <select
          aria-label="Text style"
          defaultValue="Normal text"
          className="cursor-pointer rounded bg-transparent px-1 py-0.5 text-[13px] text-[#444746] outline-none hover:bg-[#dce3ee]"
        >
          <option>Normal text</option>
          <option>Title</option>
          <option>Subtitle</option>
          <option>Heading 1</option>
          <option>Heading 2</option>
        </select>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <select
          aria-label="Font family"
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          className="w-24 cursor-pointer rounded bg-transparent px-1 py-0.5 text-[13px] text-[#444746] outline-none hover:bg-[#dce3ee]"
        >
          <option>Arial</option>
          <option>Calibri</option>
          <option>Georgia</option>
          <option>Times New Roman</option>
        </select>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <button
          type="button"
          onClick={() => setFontSize((s) => Math.max(8, s - 1))}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[16px] text-[#444746] hover:bg-[#dce3ee]"
        >
          −
        </button>
        <input
          type="text"
          aria-label="Font size"
          value={fontSize}
          onChange={(e) => {
            const v = parseInt(e.target.value, 10);
            if (!Number.isNaN(v)) setFontSize(Math.min(48, Math.max(6, v)));
          }}
          className="h-6 w-7 rounded border border-[#8e918f] bg-transparent text-center text-[12.5px] text-[#1f1f1f] outline-none focus:border-[#1a73e8] focus:bg-white"
        />
        <button
          type="button"
          onClick={() => setFontSize((s) => Math.min(36, s + 1))}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[16px] text-[#444746] hover:bg-[#dce3ee]"
        >
          +
        </button>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <button
          type="button"
          title="Bold (Ctrl+B)"
          onClick={() => execFormat('bold')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded font-serif text-[14px] font-bold text-[#444746] hover:bg-[#dce3ee]"
        >
          B
        </button>
        <button
          type="button"
          title="Italic (Ctrl+I)"
          onClick={() => execFormat('italic')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded font-serif text-[14px] italic text-[#444746] hover:bg-[#dce3ee]"
        >
          I
        </button>
        <button
          type="button"
          title="Underline (Ctrl+U)"
          onClick={() => execFormat('underline')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[14px] underline text-[#444746] hover:bg-[#dce3ee]"
        >
          U
        </button>
        <button
          type="button"
          title="Text color"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[13px] font-bold text-[#444746] hover:bg-[#dce3ee]"
        >
          <span className="border-b-[3px] border-[#1f1f1f] leading-none">A</span>
        </button>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <button
          type="button"
          title="Left align"
          onClick={() => execFormat('justifyLeft')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z" />
          </svg>
        </button>
        <button
          type="button"
          title="Center align"
          onClick={() => execFormat('justifyCenter')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z" />
          </svg>
        </button>
        <button
          type="button"
          title="Right align"
          onClick={() => execFormat('justifyRight')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z" />
          </svg>
        </button>

        <div className="mx-1 h-4.5 w-px shrink-0 bg-[#c7c7c7]" />

        <button
          type="button"
          title="Bulleted list"
          onClick={() => execFormat('insertUnorderedList')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z" />
          </svg>
        </button>
        <button
          type="button"
          title="Numbered list"
          onClick={() => execFormat('insertOrderedList')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z" />
          </svg>
        </button>
        <button
          type="button"
          title="Decrease indent"
          onClick={() => execFormat('outdent')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M11 17h10v-2H11v2zm-8-5l4 4V8l-4 4zm0 9h18v-2H3v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z" />
          </svg>
        </button>
        <button
          type="button"
          title="Increase indent"
          onClick={() => execFormat('indent')}
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-[#444746] hover:bg-[#dce3ee]"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="#444746">
            <path d="M3 21h18v-2H3v2zM3 8v8l4-4-4-4zm8 9h10v-2H11v2zM3 3v2h18V3H3zm8 6h10V7H11v2zm0 4h10v-2H11v2z" />
          </svg>
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded px-2.5 text-[13px] text-[#444746] hover:bg-[#dce3ee]"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="#444746">
              <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a.996.996 0 0 0 0-1.41l-2.34-2.34a.996.996 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
            </svg>
            <span>Editing</span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="#444746">
              <path d="M7 10l5 5 5-5z" />
            </svg>
          </button>
        </div>
      </div>

      {/* 3. Horizontal Ruler */}
      <div className="flex h-[22px] shrink-0 items-center justify-center overflow-hidden border-y border-[#dadce0] bg-[#f9fbfd]">
        <div
          className="flex h-full w-[816px] items-end justify-between px-[88px] pb-0.5 text-[10px] text-[#5f6368]"
          style={{ background: 'linear-gradient(90deg, #e8eaed 0 84px, #ffffff 84px 732px, #e8eaed 732px 100%)' }}
        >
          <span>1</span>
          <span>2</span>
          <span>3</span>
          <span>4</span>
          <span>5</span>
          <span>6</span>
          <span>7</span>
        </div>
      </div>

      {/* 4. Main Workspace */}
      <div className="relative flex flex-1 overflow-hidden">
        {/* Left Document Tabs & Outline Sidebar */}
        <aside className="hidden w-56 shrink-0 flex-col gap-1 border-r border-[#e0e2e0] bg-[#f9fbfd] py-3.5 pr-2 md:flex">
          <div className="flex items-center justify-between px-3 pb-2 text-[12px] font-medium text-[#444746]">
            <span>Document tabs</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="#444746">
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
            </svg>
          </div>
          <button
            type="button"
            onClick={() => setActiveOutline('Tab 1')}
            className={`flex cursor-pointer items-center gap-2 rounded-r-2xl px-3.5 py-1.5 text-left text-[13px] ${
              activeOutline === 'Tab 1'
                ? 'bg-[#d3e3fd] font-medium text-[#041e49]'
                : 'text-[#444746] hover:bg-[#e8f0fe] hover:text-[#1967d2]'
            }`}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="#041e49">
              <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" />
            </svg>
            <span>Tab 1</span>
          </button>

          <div className="px-3.5 pt-3 pb-1 text-[11px] font-medium tracking-wide text-[#5f6368] uppercase">Outline</div>
          {[
            { label: 'The Impact of Urbanization', indent: false },
            { label: 'Key Points to Expand', indent: true },
            { label: 'Conclusion', indent: true },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setActiveOutline(item.label)}
              className={`cursor-pointer truncate rounded-r-2xl py-1.5 pr-3 text-left text-[13px] ${
                item.indent ? 'pl-6' : 'pl-3.5'
              } ${
                activeOutline === item.label
                  ? 'bg-[#d3e3fd] font-medium text-[#041e49]'
                  : 'text-[#444746] hover:bg-[#e8f0fe] hover:text-[#1967d2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </aside>

        {/* Center Scrollable Document Page */}
        <main ref={mainScrollRef} className="flex flex-1 justify-center overflow-y-auto bg-[#f9fbfd] px-4 pt-5 pb-14">
          <div
            ref={paperRef}
            contentEditable
            suppressContentEditableWarning
            spellCheck
            className="min-h-[1056px] w-full max-w-[816px] origin-top border border-[#dadce0] bg-white px-6 py-8 text-black shadow-[0_1px_3px_1px_rgba(60,64,67,0.12)] outline-none transition-transform select-text md:px-[84px] md:py-[72px]"
            style={{
              fontFamily: `${fontFamily}, Arial, Helvetica, sans-serif`,
              fontSize: `${Math.round(fontSize * 1.33)}px`,
              lineHeight: 1.6,
              transform: `scale(${zoom})`,
            }}
          >
            <h1 className="mb-2.5 text-[22px] font-bold">The Impact of Urbanization on Modern Infrastructure</h1>
            <p className="mb-5 text-[13px] text-[#5f6368]">Draft Notes • Section 1</p>
            <p className="mb-3.5">
              Rapid urban growth over the past century has reshaped how cities plan transportation, housing, and public
              utilities. As populations concentrate in metropolitan regions, local governments face increasing pressure
              to modernize aging transit networks while maintaining sustainable environmental standards.
            </p>
            <p className="mb-3.5">
              <strong>
                To go back to the game on mobile, press the blue profile picture (S) in the top-right corner or
                double-tap the blue document icon in the top-left corner. On keyboard, press the O key twice or click
                the profile picture to return to the game.
              </strong>
            </p>
            <p className="mb-3.5">
              One of the primary challenges in urban development is balancing density with livability. High-density
              residential zones reduce average commute distances and make public transit more cost-effective, yet they
              also require careful investment in green spaces, water management, and energy grids.
            </p>
            <p className="mb-2.5">
              <strong>Key Points to Expand:</strong>
            </p>
            <ul className="mb-4 list-disc pl-6">
              <li className="mb-1.5">Public transit expansion reduces congestion and lowers per-capita emissions.</li>
              <li className="mb-1.5">Smart grid technologies help stabilize electricity demand during peak hours.</li>
              <li className="mb-1.5">
                Mixed-use zoning encourages walkable neighborhoods and supports local businesses.
              </li>
            </ul>
            <p>
              In conclusion, long-term urban resilience depends on integrating technology with community-centered design
              so that growing cities remain accessible and efficient for future generations.
            </p>
          </div>
        </main>

        {/* Right Side Panel */}
        <aside className="hidden w-[52px] shrink-0 flex-col items-center gap-3.5 border-l border-[#e0e2e0] bg-[#f9fbfd] pt-3 sm:flex">
          <button
            type="button"
            title="Calendar"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <rect x="3" y="4" width="18" height="18" rx="3" fill="#4285f4" />
              <rect x="6" y="9" width="12" height="10" rx="1" fill="#fff" />
              <text x="12" y="17" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#4285f4">
                23
              </text>
            </svg>
          </button>
          <button
            type="button"
            title="Keep"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <rect x="4" y="3" width="16" height="18" rx="2.5" fill="#fbbc04" />
              <path
                fill="#fff"
                d="M12 7a3.5 3.5 0 0 0-2 6.38V15h4v-1.62A3.5 3.5 0 0 0 12 7zm-1.5 9h3v1h-3z"
              />
            </svg>
          </button>
          <button
            type="button"
            title="Tasks"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" fill="#4285f4" />
              <path
                fill="none"
                stroke="#fff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8.5 12.2l2.3 2.3 4.8-5"
              />
            </svg>
          </button>
          <button
            type="button"
            title="Contacts"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="9" fill="#1a73e8" />
              <circle cx="12" cy="9.5" r="2.8" fill="#fff" />
              <path fill="#fff" d="M7.5 17c.6-2.2 2.4-3.5 4.5-3.5s3.9 1.3 4.5 3.5z" />
            </svg>
          </button>
          <button
            type="button"
            title="Maps"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed]"
          >
            <svg width="20" height="20" viewBox="0 0 24 24">
              <path fill="#ea4335" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z" />
              <circle cx="12" cy="9" r="2.7" fill="#fff" />
            </svg>
          </button>
          <div className="my-0.5 h-px w-5 bg-[#dadce0]" />
          <button
            type="button"
            title="Get Add-ons"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-[#e8eaed]"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#444746">
              <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
            </svg>
          </button>
        </aside>
      </div>
    </div>
  );
};
