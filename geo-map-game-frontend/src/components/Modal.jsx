export const Modal = ({
  modalClasses = "",
  mDgCls = "",
  mhCls = "",
  mbCls = "",
  mfCls = "",
  header = "",
  closeBtn = "",
  mBody = "",
  mFooter = "",
  ...restProps
}) => {
  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 ${modalClasses}`}
    >
      <div
        className={`w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 shadow-2xl overflow-hidden ${mDgCls}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b border-gray-200 dark:border-slate-700 ${mhCls}`}
        >
          <h2 className="text-xl font-bold">{header}</h2>
          {closeBtn}
        </div>
        {mBody}
        {mFooter}
      </div>
    </div>
  );
};
