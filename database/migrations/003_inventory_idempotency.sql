ALTER TABLE stock_movements
  ADD COLUMN idempotency_key varchar(100) NULL AFTER reason,
  ADD UNIQUE KEY uq_stock_movements_idempotency_key (idempotency_key);
