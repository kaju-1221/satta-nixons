"use client";

/**
 * 親要素が <Link> でラップされている場面で、内側に外部リンクを置きたいときに使う。
 * <a> をネストしないため <button> で window.open する。
 */
export default function ExternalLink({
  href,
  children,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        window.open(href, "_blank", "noopener,noreferrer");
      }}
      className={className}
    >
      {children}
    </button>
  );
}
