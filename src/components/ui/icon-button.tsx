import { MouseEventHandler } from "react";

import { cn } from "@/lib/utils";

interface IconButtonProps {
  onClick?: MouseEventHandler<HTMLButtonElement> | undefined;
  icon: React.ReactElement;
  className?: string;
  disabled?: boolean;
  label?: string;
}

const IconButton: React.FC<IconButtonProps> = ({
  onClick,
  icon,
  className,
    disabled,
    label
}) => {
  return ( 
    <button 
      onClick={onClick} 
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        'tabinet-icon-button',
        className,
        disabled && 'opacity-50 cursor-not-allowed'
      )}
    >
      {icon}
    </button>
   );
}

export default IconButton;
