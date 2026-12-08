import Button from '@app/components/Common/Button';
import ConfirmButton from '@app/components/Common/ConfirmButton';
import Header from '@app/components/Common/Header';
import LoadingSpinner from '@app/components/Common/LoadingSpinner';
import { MEDIA_GRID_CLASSES } from '@app/components/Common/MediaGridCard';
import PageTitle from '@app/components/Common/PageTitle';
import type { ViewMode } from '@app/components/Common/ViewToggle';
import ViewToggle from '@app/components/Common/ViewToggle';
import RequestItem from '@app/components/RequestList/RequestItem';
import { Permission, useUser } from '@app/hooks/useUser';
import globalMessages from '@app/i18n/globalMessages';
import {
  ArrowPathIcon,
  BarsArrowDownIcon,
  FunnelIcon,
  TrashIcon,
} from '@heroicons/react/24/solid';
import type { RequestResultsResponse } from '@server/interfaces/api/requestInterfaces';
import axios from 'axios';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { useToasts } from 'react-toast-notifications';
import useSWR, { mutate } from 'swr';

const messages = defineMessages({
  requests: 'Requests',
  showallrequests: 'Show All Requests',
  sortAdded: 'Most Recent',
  sortModified: 'Last Modified',
  deleteavailable: 'Delete All Available ({count})',
  deleting: 'Deleting…',
  availabledeleted:
    '{count, plural, one {# available request} other {# available requests}} deleted.',
  availabledeletefailed:
    'Something went wrong while deleting the available requests.',
});

enum Filter {
  ALL = 'all',
  PENDING = 'pending',
  APPROVED = 'approved',
  PROCESSING = 'processing',
  AVAILABLE = 'available',
  UNAVAILABLE = 'unavailable',
  FAILED = 'failed',
}

type Sort = 'added' | 'modified';

// No pagination: everything is fetched at once (items load their details lazily)
const SHOW_ALL = 100000;

const RequestList = () => {
  const router = useRouter();
  const intl = useIntl();
  const { user } = useUser({
    id: Number(router.query.userId),
  });
  const { user: currentUser, hasPermission } = useUser();
  const { addToast } = useToasts();
  const [currentFilter, setCurrentFilter] = useState<Filter>(Filter.PENDING);
  const [currentSort, setCurrentSort] = useState<Sort>('added');
  const [currentView, setCurrentView] = useState<ViewMode>('list');
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data,
    error,
    mutate: revalidate,
  } = useSWR<RequestResultsResponse>(
    `/api/v1/request?take=${SHOW_ALL}&skip=0&filter=${currentFilter}&sort=${currentSort}${
      router.pathname.startsWith('/profile')
        ? `&requestedBy=${currentUser?.id}`
        : router.query.userId
        ? `&requestedBy=${router.query.userId}`
        : ''
    }`
  );

  const { data: requestCount } = useSWR<{ available: number }>(
    '/api/v1/request/count'
  );
  const availableCount = requestCount?.available ?? 0;
  // Bulk delete is global, so it is not offered on per-user request lists
  const canDeleteAvailable =
    hasPermission(Permission.MANAGE_REQUESTS) &&
    !router.pathname.startsWith('/profile') &&
    !router.query.userId &&
    availableCount > 0;

  const deleteAvailable = async () => {
    setIsDeleting(true);

    try {
      const response = await axios.delete<{ deleted: number }>(
        '/api/v1/request/available'
      );
      addToast(
        intl.formatMessage(messages.availabledeleted, {
          count: response.data.deleted,
        }),
        { autoDismiss: true, appearance: 'success' }
      );
      revalidate();
      mutate('/api/v1/request/count');
    } catch (e) {
      addToast(intl.formatMessage(messages.availabledeletefailed), {
        autoDismiss: true,
        appearance: 'error',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  // Restore last set filter values on component mount
  useEffect(() => {
    const filterString = window.localStorage.getItem('rl-filter-settings');

    if (filterString) {
      const filterSettings = JSON.parse(filterString);

      setCurrentFilter(filterSettings.currentFilter);
      setCurrentSort(filterSettings.currentSort);
      setCurrentView(filterSettings.currentView === 'grid' ? 'grid' : 'list');
    }

    // If filter value is provided in query, use that instead
    if (Object.values(Filter).includes(router.query.filter as Filter)) {
      setCurrentFilter(router.query.filter as Filter);
    }
  }, [router.query.filter]);

  // Set filter values to local storage any time they are changed
  useEffect(() => {
    window.localStorage.setItem(
      'rl-filter-settings',
      JSON.stringify({
        currentFilter,
        currentSort,
        currentView,
      })
    );
  }, [currentFilter, currentSort, currentView]);

  if (!data && !error) {
    return <LoadingSpinner />;
  }

  if (!data) {
    return <LoadingSpinner />;
  }

  return (
    <>
      <PageTitle
        title={[
          intl.formatMessage(messages.requests),
          router.query.userId ? user?.displayName : '',
        ]}
      />
      <div className="mb-4 flex flex-col justify-between lg:flex-row lg:items-end">
        <Header
          subtext={
            router.pathname.startsWith('/profile') ? (
              <Link href={`/profile`}>
                <a className="hover:underline">{currentUser?.displayName}</a>
              </Link>
            ) : router.query.userId ? (
              <Link href={`/users/${user?.id}`}>
                <a className="hover:underline">{user?.displayName}</a>
              </Link>
            ) : (
              ''
            )
          }
        >
          {intl.formatMessage(messages.requests)}
        </Header>
        <div className="mt-2 flex flex-grow flex-col sm:flex-row lg:flex-grow-0">
          <div className="mb-2 flex flex-grow sm:mb-0 sm:mr-2 lg:flex-grow-0">
            <span className="inline-flex cursor-default items-center rounded-l-md border border-r-0 border-gray-500 bg-gray-800 px-3 text-sm text-gray-100">
              <FunnelIcon className="h-6 w-6" />
            </span>
            <select
              id="filter"
              name="filter"
              onChange={(e) => {
                setCurrentFilter(e.target.value as Filter);
                router.push({
                  pathname: router.pathname,
                  query: router.query.userId
                    ? { userId: router.query.userId }
                    : {},
                });
              }}
              value={currentFilter}
              className="rounded-r-only"
            >
              <option value="all">
                {intl.formatMessage(globalMessages.all)}
              </option>
              <option value="pending">
                {intl.formatMessage(globalMessages.pending)}
              </option>
              <option value="approved">
                {intl.formatMessage(globalMessages.approved)}
              </option>
              <option value="processing">
                {intl.formatMessage(globalMessages.processing)}
              </option>
              <option value="failed">
                {intl.formatMessage(globalMessages.failed)}
              </option>
              <option value="available">
                {intl.formatMessage(globalMessages.available)}
              </option>
              <option value="unavailable">
                {intl.formatMessage(globalMessages.unavailable)}
              </option>
            </select>
          </div>
          <div className="mb-2 flex flex-grow sm:mb-0 lg:flex-grow-0">
            <span className="inline-flex cursor-default items-center rounded-l-md border border-r-0 border-gray-500 bg-gray-800 px-3 text-gray-100 sm:text-sm">
              <BarsArrowDownIcon className="h-6 w-6" />
            </span>
            <select
              id="sort"
              name="sort"
              onChange={(e) => {
                setCurrentSort(e.target.value as Sort);
                router.push({
                  pathname: router.pathname,
                  query: router.query.userId
                    ? { userId: router.query.userId }
                    : {},
                });
              }}
              value={currentSort}
              className="rounded-r-only"
            >
              <option value="added">
                {intl.formatMessage(messages.sortAdded)}
              </option>
              <option value="modified">
                {intl.formatMessage(messages.sortModified)}
              </option>
            </select>
          </div>
          <ViewToggle value={currentView} onChange={setCurrentView} />
          {canDeleteAvailable && (
            <div className="mb-2 sm:mb-0 sm:ml-2">
              {isDeleting ? (
                <Button buttonType="danger" className="w-full" disabled>
                  <ArrowPathIcon
                    className="animate-spin"
                    style={{ animationDirection: 'reverse' }}
                  />
                  <span>{intl.formatMessage(messages.deleting)}</span>
                </Button>
              ) : (
                <ConfirmButton
                  onClick={deleteAvailable}
                  confirmText={intl.formatMessage(globalMessages.areyousure)}
                  className="w-full"
                >
                  <TrashIcon />
                  <span>
                    {intl.formatMessage(messages.deleteavailable, {
                      count: availableCount,
                    })}
                  </span>
                </ConfirmButton>
              )}
            </div>
          )}
        </div>
      </div>
      {currentView === 'grid' ? (
        <div className={MEDIA_GRID_CLASSES}>
          {data.results.map((request) => (
            <RequestItem
              key={`request-grid-${request.id}`}
              request={request}
              revalidateList={() => revalidate()}
              layout="grid"
            />
          ))}
        </div>
      ) : (
        data.results.map((request) => {
          return (
            <div className="py-2" key={`request-list-${request.id}`}>
              <RequestItem
                request={request}
                revalidateList={() => revalidate()}
              />
            </div>
          );
        })
      )}

      {data.results.length === 0 && (
        <div className="flex w-full flex-col items-center justify-center py-24 text-white">
          <span className="text-2xl text-gray-400">
            {intl.formatMessage(globalMessages.noresults)}
          </span>
          {currentFilter !== Filter.ALL && (
            <div className="mt-4">
              <Button
                buttonType="primary"
                onClick={() => setCurrentFilter(Filter.ALL)}
              >
                {intl.formatMessage(messages.showallrequests)}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default RequestList;
