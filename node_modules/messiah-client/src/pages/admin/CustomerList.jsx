import { useEffect, useState, useMemo } from 'react';
import { api } from '../../lib/api';
import ConfirmDialog from '../../components/ConfirmDialog';
import './CustomerList.css';

export default function CustomerList() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [customerToFlag, setCustomerToFlag] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all', 'flagged', 'active'

  useEffect(() => {
    loadCustomers();
  }, []);

  const loadCustomers = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await api('/customers/admin/list', { auth: true });
      setCustomers(data || []);
    } catch (e) {
      setError(e?.message || 'Failed to load customers');
      console.error('Failed to load customers:', e);
    } finally {
      setLoading(false);
    }
  };

  const filteredCustomers = useMemo(() => {
    let filtered = customers;
    
    // Filter by status
    if (filterStatus === 'flagged') {
      filtered = filtered.filter(c => c.isFlagged);
    } else if (filterStatus === 'active') {
      filtered = filtered.filter(c => !c.isFlagged);
    }
    
    // Filter by search term
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(c => 
        (c.name || '').toLowerCase().includes(term) ||
        (c.email || '').toLowerCase().includes(term) ||
        (c.phoneNumber || '').includes(term)
      );
    }
    
    return filtered;
  }, [customers, searchTerm, filterStatus]);


  const handleToggleFlag = (customer) => {
    setCustomerToFlag(customer);
    setConfirmOpen(true);
  };

  const confirmToggleFlag = async () => {
    if (!customerToFlag) return;
    const id = String(customerToFlag._id || customerToFlag.id);
    setTogglingId(id);
    try {
      const updated = await api(`/customers/admin/${encodeURIComponent(id)}/flag`, {
        method: 'PUT',
        auth: true,
        body: { isFlagged: !customerToFlag.isFlagged }
      });
      setCustomers(prev => prev.map(c => String(c._id || c.id) === id ? { ...c, isFlagged: updated.user.isFlagged } : c));
      try {
        if (window.__APP_TOAST) {
          window.__APP_TOAST({
            title: 'Customer updated',
            body: `${updated.user.name} has been ${updated.user.isFlagged ? 'flagged' : 'unflagged'}`,
            type: 'success'
          });
        }
      } catch {}
    } catch (e) {
      try {
        if (window.__APP_TOAST) {
          window.__APP_TOAST({
            title: 'Update failed',
            body: e?.message || 'Unable to update customer',
            type: 'danger'
          });
        }
      } catch {}
    } finally {
      setTogglingId(null);
      setCustomerToFlag(null);
      setConfirmOpen(false);
    }
  };

  if (loading) {
    return (
      <div className="customer-list-page">
        <div className="cl-header">
          <div className="cl-header-content">
            <h1 className="cl-title">
              <i className="bi bi-people-fill me-2"></i>
              Customer List
            </h1>
            <p className="cl-subtitle">Manage customers and flag those who make fake or bogus orders</p>
          </div>
        </div>
        <div className="cl-loading">
          <div className="cl-spinner"></div>
          <p>Loading customers...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="customer-list-page">
      <div className="cl-header">
        <div className="cl-header-content">
          <h1 className="cl-title">
            <i className="bi bi-people-fill me-2"></i>
            Customer List
          </h1>
          <p className="cl-subtitle">Manage customers and flag those who make fake or bogus orders</p>
        </div>
      </div>

      {/* Filters and Search */}
      <div className="cl-filters">
        <div className="cl-search-box">
          <i className="bi bi-search cl-search-icon"></i>
          <input
            type="text"
            className="cl-search-input"
            placeholder="Search by name, email, or phone number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button
              className="cl-search-clear"
              onClick={() => setSearchTerm('')}
              title="Clear search"
            >
              <i className="bi bi-x"></i>
            </button>
          )}
        </div>
        <div className="cl-filter-buttons">
          <button
            className={`cl-filter-btn ${filterStatus === 'all' ? 'active' : ''}`}
            onClick={() => setFilterStatus('all')}
          >
            All
          </button>
          <button
            className={`cl-filter-btn ${filterStatus === 'active' ? 'active' : ''}`}
            onClick={() => setFilterStatus('active')}
          >
            Active
          </button>
          <button
            className={`cl-filter-btn ${filterStatus === 'flagged' ? 'active' : ''}`}
            onClick={() => setFilterStatus('flagged')}
          >
            Flagged
          </button>
        </div>
      </div>

      {error && (
        <div className="cl-error">
          <i className="bi bi-exclamation-circle me-2"></i>
          {error}
        </div>
      )}

      {/* Customer Table */}
      <div className="cl-content">
        {filteredCustomers.length === 0 ? (
          <div className="cl-empty">
            <i className="bi bi-inbox"></i>
            <p>{searchTerm || filterStatus !== 'all' ? 'No customers match your filters' : 'No customers found'}</p>
            {(searchTerm || filterStatus !== 'all') && (
              <button
                className="cl-clear-filters"
                onClick={() => {
                  setSearchTerm('');
                  setFilterStatus('all');
                }}
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="cl-table-wrapper">
            <table className="cl-table">
              <thead>
                <tr>
                  <th className="cl-th-name">Name</th>
                  <th className="cl-th-email">Email</th>
                  <th className="cl-th-phone">Phone Number</th>
                  <th className="cl-th-orders">Orders</th>
                  <th className="cl-th-status">Status</th>
                  <th className="cl-th-action">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.map(customer => {
                  const id = String(customer._id || customer.id);
                  const isToggling = String(togglingId) === id;
                  return (
                    <tr
                      key={id}
                      className={`cl-table-row ${customer.isFlagged ? 'flagged' : ''}`}
                    >
                      <td className="cl-td-name">
                        <div className="cl-name-cell">
                          <div className="cl-name-avatar">
                            <i className="bi bi-person-fill"></i>
                          </div>
                          <span className="cl-name-text">{customer.name || 'N/A'}</span>
                        </div>
                      </td>
                      <td className="cl-td-email">
                        <span className="cl-email-text">{customer.email || 'N/A'}</span>
                      </td>
                      <td className="cl-td-phone">
                        {customer.phoneNumber ? (
                          <a href={`tel:${customer.phoneNumber}`} className="cl-phone-link">
                            {customer.phoneNumber}
                          </a>
                        ) : (
                          <span className="cl-phone-text">N/A</span>
                        )}
                      </td>
                      <td className="cl-td-orders">
                        <span className="cl-order-count">
                          <i className="bi bi-cart-fill me-1"></i>
                          {customer.orderCount || 0}
                        </span>
                      </td>
                      <td className="cl-td-status">
                        {customer.isFlagged ? (
                          <span className="cl-badge flagged">
                            <i className="bi bi-exclamation-triangle-fill me-1"></i>
                            Flagged
                          </span>
                        ) : (
                          <span className="cl-badge active">
                            <i className="bi bi-check-circle-fill me-1"></i>
                            Active
                          </span>
                        )}
                      </td>
                      <td className="cl-td-action">
                        <button
                          className={`cl-action-btn ${customer.isFlagged ? 'unflag' : 'flag'}`}
                          disabled={isToggling}
                          onClick={() => handleToggleFlag(customer)}
                          title={customer.isFlagged ? 'Unflag customer' : 'Flag customer (fake/bogus orders)'}
                        >
                          {isToggling ? (
                            <>
                              <span className="cl-spinner-small"></span>
                              <span>Updating...</span>
                            </>
                          ) : customer.isFlagged ? (
                            <>
                              <i className="bi bi-check-circle me-1"></i>
                              <span>Unflag</span>
                            </>
                          ) : (
                            <>
                              <i className="bi bi-exclamation-triangle me-1"></i>
                              <span>Flag</span>
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={customerToFlag?.isFlagged ? 'Unflag Customer' : 'Flag Customer'}
        message={
          customerToFlag?.isFlagged
            ? `Are you sure you want to unflag ${customerToFlag?.name}? They will no longer be marked as a fake/bogus order customer.`
            : `Are you sure you want to flag ${customerToFlag?.name}? This customer will be marked as making fake/bogus orders. Their future orders will show a warning in the PENDING status.`
        }
        confirmText={customerToFlag?.isFlagged ? 'Unflag' : 'Flagged'}
        cancelText="Cancel"
        type="warning"
        size="sm"
        confirmIcon={customerToFlag?.isFlagged ? 'bi bi-check-circle' : 'bi bi-exclamation-triangle-fill'}
        cancelIcon="bi bi-x-lg"
        onConfirm={confirmToggleFlag}
        onCancel={() => {
          setConfirmOpen(false);
          setCustomerToFlag(null);
        }}
      />
    </div>
  );
}

