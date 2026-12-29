import { motion } from "framer-motion";
import { useShallow } from "zustand/shallow";
import { usePdfStore } from "../../store/usePdfStore";
import { ProgressBar } from "../../components/ProgressBar";
import { Button } from "../../components/Button";
import { File, Folder, X } from "lucide-react";

export function Processing() {
  const { processingProgress, processingCurrent, processingTotal } =
    usePdfStore(
      useShallow((s) => ({
        processingProgress: s.processingProgress,
        processingCurrent: s.processingCurrent,
        processingTotal: s.processingTotal,
      })),
    );

  return (
    <div className="flex flex-col items-center justify-center h-full bg-surf-2 px-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.3 }}
        className="w-full max-w-md text-center"
      >
        <div
          className="flex justify-center mb-8"
          role="status"
          aria-label="Splitting PDF"
        >
          <motion.div
            aria-hidden="true"
            className="w-16 h-16 border-4 border-bdr border-t-acc rounded-full"
            animate={{ rotate: 360 }}
            transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
          />
        </div>

        <h2 className="text-ink-1 text-2xl font-semibold mb-2">
          Splitting PDF…
        </h2>
        <p className="text-ink-3 mb-8">
          Writing file {processingCurrent + 1} of {processingTotal}
        </p>

        <ProgressBar value={processingProgress} className="w-full" />
        <div className="mt-2 text-ink-3 text-sm text-right">
          {Math.round(processingProgress * 100)}%
        </div>
      </motion.div>
    </div>
  );
}

export function Complete() {
  const { outputFilePaths, reset, saveDirectory } = usePdfStore(
    useShallow((s) => ({
      outputFilePaths: s.outputFilePaths,
      reset: s.reset,
      saveDirectory: s.saveDirectory,
    })),
  );

  const handleOpenFolder = async () => {
    if (saveDirectory) {
      await window.electronAPI.openPath(saveDirectory);
    } else if (outputFilePaths.length > 0) {
      const dir = outputFilePaths[0]
        .replace(/\\/g, "/")
        .split("/")
        .slice(0, -1)
        .join("/");
      await window.electronAPI.openPath(dir);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-full bg-surf-2 px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-lg text-center"
      >
        <CheckmarkCircle />

        <h2 className="text-ink-1 text-3xl font-bold mb-3">Done!</h2>
        <p className="text-ink-2 text-lg mb-8">
          {outputFilePaths.length} file{outputFilePaths.length !== 1 ? "s" : ""}{" "}
          created successfully
        </p>

        <motion.div
          className="text-left space-y-2 mb-8"
          initial="hidden"
          animate="visible"
          variants={{
            visible: {
              transition: { staggerChildren: 0.05, delayChildren: 0.2 },
            },
          }}
        >
          {outputFilePaths.map((fp) => {
            const name = fp.replace(/\\/g, "/").split("/").pop() ?? fp;
            return (
              <motion.div
                key={fp}
                variants={{
                  hidden: { opacity: 0, x: -8 },
                  visible: { opacity: 1, x: 0 },
                }}
                transition={{ duration: 0.2, ease: [0, 0, 0.2, 1] }}
                className="flex items-center gap-3 bg-surf-1/60 border border-bdr rounded-lg px-4 py-3"
              >
                <File size={16} strokeWidth={2} className="text-success" />
                <span className="text-ink-1 text-sm font-mono flex-1 truncate">
                  {name}
                </span>
              </motion.div>
            );
          })}
        </motion.div>

        <div className="flex items-center justify-center gap-4">
          <Button variant="secondary" onClick={reset}>
            Split Another PDF
          </Button>
          <Button variant="primary" onClick={handleOpenFolder}>
            <Folder size={16} strokeWidth={2} />
            Open Folder
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

export function ErrorScreen() {
  const {
    errorMessage,
    reset,
    setPhase,
    loadedPdf,
    groups,
    outputFilePaths,
    processingTotal,
  } = usePdfStore(
    useShallow((s) => ({
      errorMessage: s.errorMessage,
      reset: s.reset,
      setPhase: s.setPhase,
      loadedPdf: s.loadedPdf,
      groups: s.groups,
      outputFilePaths: s.outputFilePaths,
      processingTotal: s.processingTotal,
    })),
  );

  const retryPhase = !loadedPdf
    ? "drop"
    : groups.some((g) => g.pageIndices.length > 0)
      ? "configuring"
      : "selecting";

  const retryLabel =
    retryPhase === "drop"
      ? "Try Another File"
      : retryPhase === "selecting"
        ? "Back to Pages"
        : "Try Again";

  return (
    <div className="flex flex-col items-center justify-center h-full bg-surf-2 px-8">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md text-center"
      >
        <div className="w-20 h-20 rounded-full bg-danger-solid/20 border border-danger-solid/40 flex items-center justify-center mx-auto mb-6">
          <X size={36} strokeWidth={2} className="text-danger" />
        </div>
        <h2 className="text-ink-1 text-2xl font-semibold mb-3">
          Something went wrong
        </h2>
        <p
          role="alert"
          className="text-ink-2 mb-8 text-sm font-mono bg-surf-1 rounded-lg px-4 py-3 text-left break-all select-text cursor-text"
        >
          {errorMessage}
        </p>
        {outputFilePaths.length > 0 && (
          <div className="mb-8 text-left">
            <p className="text-ink-2 text-sm mb-2">
              {outputFilePaths.length} of{" "}
              {Math.max(processingTotal, outputFilePaths.length)} file
              {processingTotal === 1 ? " was" : "s were"} written before the
              error:
            </p>
            <ul className="space-y-1">
              {outputFilePaths.map((fp) => (
                <li
                  key={fp}
                  className="text-ink-3 text-xs font-mono truncate"
                  title={fp}
                >
                  {fp.replace(/\\/g, "/").split("/").pop() ?? fp}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex items-center justify-center gap-4">
          <Button variant="secondary" onClick={reset}>
            Start Over
          </Button>
          <Button variant="primary" onClick={() => setPhase(retryPhase)}>
            {retryLabel}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

function CheckmarkCircle() {
  return (
    <div className="flex justify-center mb-6" aria-hidden="true">
      <motion.div
        className="w-24 h-24 rounded-full bg-success/20 border border-success/40 flex items-center justify-center"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 15, delay: 0.1 }}
      >
        <motion.svg
          width="48"
          height="48"
          viewBox="0 0 48 48"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
        >
          <motion.path
            d="M10 24L20 34L38 14"
            stroke="var(--success)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut", delay: 0.3 }}
          />
        </motion.svg>
      </motion.div>
    </div>
  );
}
