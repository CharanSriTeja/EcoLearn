import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { Button, Modal, Spinner } from '../../components/ui';
import { fetchPrivatePhotoBlobUrl } from './tasksApi';

function PrivatePhotoThumb({ fileId, index, onOpen }) {
  const [blobUrl, setBlobUrl] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl = null;
    fetchPrivatePhotoBlobUrl(fileId)
      .then((url) => {
        if (!active) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setBlobUrl(url);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [fileId]);

  if (error) {
    return (
      <div className="flex h-32 items-center justify-center rounded-control border border-danger/40 bg-danger-soft p-2 text-xs text-on-danger-soft">
        Unable to load photo {index + 1}
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className="flex h-32 items-center justify-center rounded-control border border-border-subtle bg-surface-muted">
        <Spinner size="sm" label={`Loading photo ${index + 1}`} />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(index, blobUrl)}
      aria-label={`Inspect submitted photo ${index + 1} full size`}
      className="group relative overflow-hidden rounded-control border border-border-subtle bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <img
        src={blobUrl}
        alt={`Student submission photo ${index + 1}`}
        className="h-36 w-full object-cover transition-transform duration-150 group-hover:scale-105 motion-reduce:transition-none"
      />
      <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-badge bg-black/75 px-2 py-0.5 text-xs font-semibold text-white">
        <ZoomIn size={12} aria-hidden="true" />
        <span>Zoom</span>
      </span>
    </button>
  );
}

export function PrivatePhotoViewer({ photos = [], caption = '' }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [modalUrl, setModalUrl] = useState(null);

  useEffect(() => {
    if (activeIndex === null || !photos[activeIndex]) {
      setModalUrl(null);
      return undefined;
    }
    let active = true;
    let url = null;
    fetchPrivatePhotoBlobUrl(photos[activeIndex].fileId)
      .then((u) => {
        if (!active) {
          URL.revokeObjectURL(u);
          return;
        }
        url = u;
        setModalUrl(u);
      })
      .catch(() => {
        if (active) setModalUrl(null);
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [activeIndex, photos]);

  useEffect(() => {
    if (activeIndex === null) return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowRight' && photos.length > 1) {
        setActiveIndex((i) => (i + 1) % photos.length);
        setZoom(1);
      } else if (e.key === 'ArrowLeft' && photos.length > 1) {
        setActiveIndex((i) => (i - 1 + photos.length) % photos.length);
        setZoom(1);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))));
      } else if (e.key === '0') {
        setZoom(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, photos.length]);

  if (!photos || photos.length === 0) {
    return <p className="m-0 text-sm text-text-muted">No photos attached.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p, idx) => (
          <PrivatePhotoThumb
            key={String(p.fileId)}
            fileId={p.fileId}
            index={idx}
            onOpen={(i) => {
              setActiveIndex(i);
              setZoom(1);
            }}
          />
        ))}
      </div>

      {caption && (
        <div className="rounded-control border border-border-subtle bg-surface-muted p-3 text-sm text-text">
          <span className="font-semibold">Caption: </span>
          {caption}
        </div>
      )}

      <Modal
        open={activeIndex !== null}
        onClose={() => setActiveIndex(null)}
        closeOnEscape
        size="xl"
        title={
          activeIndex !== null
            ? `Photo ${activeIndex + 1} of ${photos.length}`
            : 'Photo Preview'
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {photos.length > 1 && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setActiveIndex((i) => (i - 1 + photos.length) % photos.length);
                      setZoom(1);
                    }}
                    aria-label="Previous photo"
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                    <span>Prev</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setActiveIndex((i) => (i + 1) % photos.length);
                      setZoom(1);
                    }}
                    aria-label="Next photo"
                  >
                    <span>Next</span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Button>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                disabled={zoom <= 1}
                aria-label="Zoom out"
              >
                <ZoomOut size={16} aria-hidden="true" />
              </Button>
              <span className="text-xs font-bold text-text">{Math.round(zoom * 100)}%</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                disabled={zoom >= 2.5}
                aria-label="Zoom in"
              >
                <ZoomIn size={16} aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom"
              >
                <RotateCcw size={16} aria-hidden="true" />
              </Button>
            </div>
          </div>
        }
      >
        <div className="max-h-[65vh] overflow-auto rounded-control border border-border-subtle bg-bg p-2 text-center">
          {modalUrl ? (
            <img
              src={modalUrl}
              alt={`Submitted photo ${activeIndex + 1} enlarged`}
              style={{ '--zoom-scale': `${zoom}` }}
              className="mx-auto max-h-[60vh] origin-center scale-[var(--zoom-scale)] rounded object-contain transition-transform duration-150 motion-reduce:transition-none"
            />
          ) : (
            <div className="flex h-48 items-center justify-center">
              <Spinner size="md" label="Loading enlarged photo" />
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

export default PrivatePhotoViewer;
