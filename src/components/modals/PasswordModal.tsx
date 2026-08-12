import { useState } from "react";
import { styles } from "../../styles/theme";
import { PasswordIntent } from "../../types";
import { useFocusTrap } from "../../utils/useFocusTrap";

interface PasswordModalProps {
  target: PasswordIntent;
  defaultPassword?: string;
  onClose: () => void;
  onSubmit: (password: string) => void;
}

export default function PasswordModal({ target, defaultPassword = "", onClose, onSubmit }: PasswordModalProps) {
  // Initialize the focus trap (always active when this component is mounted)
  const modalRef = useFocusTrap(true);

  // The modal now handles its own eye-icon state!
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const inputElement = e.currentTarget.elements.namedItem('pwd') as HTMLInputElement;
    onSubmit(inputElement.value);
  };

  return (
    <div style={styles.modalOverlay} onClick={onClose}>
      <div ref={modalRef} style={styles.modalContent} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ margin: "0 0 1rem 0", color: "#cdd6f4" }}>
          {target.action === 'join' ? "Server Password Required" : "Set Server Password"}
        </h3>
        
        <form onSubmit={handleSubmit} style={styles.modalForm}>
          <div style={{ position: "relative", width: "100%", marginBottom: "1rem" }}>
            <input 
              name="pwd"
              type={showPassword ? "text" : "password"} 
              autoFocus 
              defaultValue={defaultPassword} 
              placeholder="Enter password..." 
              style={{
                ...styles.modalInput,
                width: "100%", 
                boxSizing: "border-box",
                paddingRight: "2.5rem" 
              }} 
            />
            <button
              type="button" 
              onClick={() => setShowPassword(!showPassword)}
              tabIndex={-1} 
              style={{
                position: "absolute",
                right: "10px",
                top: "50%",
                transform: "translateY(-50%)",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                fontSize: "1.1rem",
                color: "#a6adc8",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "4px"
              }}
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "🙈" : "👁️"}
            </button>
          </div>
          <div style={styles.modalActions}>
            <button type="button" style={styles.cancelButton} onClick={onClose}>Cancel</button>
            <button type="submit" style={styles.submitButton}>
              {target.action === 'join' ? "Connect" : "Save Password"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}