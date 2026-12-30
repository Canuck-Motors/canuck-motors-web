import styles from "./BrandDrive.module.css";

export default function BrandDrive() {
  return (
    <div className={styles.car} aria-hidden="true">
      <div className={styles.photo} />
    </div>
  );
}
