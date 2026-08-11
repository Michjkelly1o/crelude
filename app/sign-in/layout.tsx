export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return (
    // flex + h-dvh ensures the child page fills the full viewport so justify-center works.
    // On mobile: overflow-y-auto lets the form scroll if the soft keyboard pushes content.
    // On lg+: overflow-hidden locks the desktop split-pane layout.
    <div className="flex flex-col h-dvh overflow-y-auto lg:overflow-hidden bg-background">
      {children}
    </div>
  );
}
