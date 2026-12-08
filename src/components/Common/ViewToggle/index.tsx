import { ListBulletIcon, Squares2X2Icon } from '@heroicons/react/24/solid';
import { defineMessages, useIntl } from 'react-intl';

const messages = defineMessages({
  listview: 'List View',
  gridview: 'Grid View',
});

export type ViewMode = 'list' | 'grid';

interface ViewToggleProps {
  value: ViewMode;
  onChange: (value: ViewMode) => void;
}

const ViewToggle = ({ value, onChange }: ViewToggleProps) => {
  const intl = useIntl();

  const options: { mode: ViewMode; label: string; icon: React.ReactNode }[] = [
    {
      mode: 'list',
      label: intl.formatMessage(messages.listview),
      icon: <ListBulletIcon className="h-6 w-6" />,
    },
    {
      mode: 'grid',
      label: intl.formatMessage(messages.gridview),
      icon: <Squares2X2Icon className="h-6 w-6" />,
    },
  ];

  return (
    <div className="mb-2 flex sm:mb-0 sm:ml-2" role="group">
      {options.map(({ mode, label, icon }, index) => (
        <button
          key={mode}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={value === mode}
          onClick={() => onChange(mode)}
          className={`inline-flex flex-1 items-center justify-center border px-3 py-2 text-gray-100 transition sm:flex-none ${
            index === 0 ? 'rounded-l-md' : 'rounded-r-md border-l-0'
          } ${
            value === mode
              ? 'border-indigo-500 bg-indigo-600 hover:bg-indigo-500'
              : 'border-gray-500 bg-gray-800 hover:bg-gray-700'
          }`}
        >
          {icon}
        </button>
      ))}
    </div>
  );
};

export default ViewToggle;
