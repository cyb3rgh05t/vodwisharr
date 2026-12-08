import Button from '@app/components/Common/Button';
import useClickOutside from '@app/hooks/useClickOutside';
import { forwardRef, useEffect, useRef, useState } from 'react';

interface ConfirmButtonProps {
  // A returned promise keeps the button in a loading state until it settles
  onClick: () => void | Promise<unknown>;
  confirmText: React.ReactNode;
  className?: string;
  buttonSize?: 'default' | 'lg' | 'md' | 'sm';
  children: React.ReactNode;
}

const ConfirmButton = forwardRef<HTMLButtonElement, ConfirmButtonProps>(
  ({ onClick, children, confirmText, className, buttonSize }, parentRef) => {
    const ref = useRef(null);
    const mounted = useRef(true);
    const [isClicked, setIsClicked] = useState(false);
    const [isPending, setIsPending] = useState(false);

    useClickOutside(ref, () => {
      if (!isPending) {
        setIsClicked(false);
      }
    });

    useEffect(() => {
      mounted.current = true;

      return () => {
        mounted.current = false;
      };
    }, []);

    return (
      <Button
        ref={parentRef}
        buttonType="danger"
        buttonSize={buttonSize}
        isLoading={isPending}
        className={`relative overflow-hidden ${className}`}
        onClick={(e) => {
          e.preventDefault();

          if (!isClicked) {
            setIsClicked(true);
            return;
          }

          const result = onClick();

          if (result instanceof Promise) {
            setIsPending(true);
            result.finally(() => {
              if (mounted.current) {
                setIsPending(false);
                setIsClicked(false);
              }
            });
          }
        }}
      >
        <div
          ref={ref}
          className={`relative inset-0 flex h-full w-full transform-gpu items-center justify-center transition duration-300 ${
            isClicked
              ? '-translate-y-full opacity-0'
              : 'translate-y-0 opacity-100'
          }`}
        >
          {children}
        </div>
        <div
          ref={ref}
          className={`absolute inset-0 flex h-full w-full transform-gpu items-center justify-center transition duration-300 ${
            isClicked
              ? 'translate-y-0 opacity-100'
              : 'translate-y-full opacity-0'
          }`}
        >
          {confirmText}
        </div>
      </Button>
    );
  }
);

ConfirmButton.displayName = 'ConfirmButton';

export default ConfirmButton;
