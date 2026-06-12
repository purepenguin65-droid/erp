interface UploadZoneProps {
  label: string;
  description: string;
  uploaded: boolean;
  rowCount?: number;
  onUpload: (file: File) => void;
  loading?: boolean;
}

export default function UploadZone({
  label,
  description,
  uploaded,
  rowCount,
  onUpload,
  loading,
}: UploadZoneProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUpload(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onUpload(file);
  };

  return (
    <div
      className={`border-2 border-dashed rounded-xl p-5 transition-colors ${
        uploaded ? "border-green-300 bg-green-50" : "border-slate-300 bg-white hover:border-blue-400"
      }`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="font-semibold text-slate-800">{label}</h3>
          <p className="text-sm text-slate-500 mt-1">{description}</p>
          {uploaded && rowCount !== undefined && (
            <p className="text-sm text-green-700 mt-2 font-medium">{rowCount.toLocaleString()}행 업로드됨</p>
          )}
        </div>
        <label className="cursor-pointer shrink-0">
          <span
            className={`inline-flex items-center px-4 py-2 rounded-lg text-sm font-medium ${
              loading
                ? "bg-slate-200 text-slate-500"
                : "bg-blue-600 text-white hover:bg-blue-700"
            }`}
          >
            {loading ? "업로드 중..." : uploaded ? "다시 선택" : "CSV 선택"}
          </span>
          <input
            type="file"
            accept=".csv"
            className="hidden"
            disabled={loading}
            onChange={handleChange}
          />
        </label>
      </div>
    </div>
  );
}
