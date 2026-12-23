// src/components/Modal.js

const Modal = ({ isOpen, onClose, children, head, bg, maxWidth = "max-w-lg md:w-3/4 lg:w-1/2" }) => {
  if (!isOpen) return null; // If the modal is not open, return null

  return (
    <div>
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50 h-full p-4 md:p-8">
        <div className={`${bg ? bg : 'bg-white'} p-6 rounded-lg shadow-lg w-full ${maxWidth} h-fit max-h-[85vh] overflow-auto relative`}>
          <h2 className="text-2xl font-bold mb-4">{head}</h2>
          <button
            onClick={onClose}
            className="absolute top-4 right-5 text-gray-500 hover:text-gray-900 font-bold text-3xl"
          >
            &times;
          </button>
          {children} {/* Render children (the form) */}
        </div>
      </div>
    </div>
  );
};

export default Modal;
