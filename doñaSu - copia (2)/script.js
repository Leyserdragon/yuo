class ShoppingCart {
    constructor() {
        this.cart = JSON.parse(localStorage.getItem('cart')) || [];
        this.products = [];
        this.ADMIN_PASSWORD = '1256';
        this.socket = null;
        this.apiAvailable = false;
        this.loadProducts().then(() => {
            this.init();
            this.initSocket();
        });
    }

    init() {
        this.renderProducts();
        this.updateCartUI();
        this.setupEventListeners();
    }

    async loadProducts() {
        // Intentar cargar desde la API
        try {
            const res = await fetch('/api/products');
            if (res.ok) {
                const data = await res.json();
                this.products = data;
                this.apiAvailable = true;
                this.saveProducts();
                return;
            }
        } catch (e) {
            // no disponible - fallback
        }

        const stored = JSON.parse(localStorage.getItem('products'));
        if (stored && Array.isArray(stored) && stored.length) {
            this.products = stored;
            return;
        }

        // Si no hay productos en localStorage, leer del DOM inicial (caso legacy)
        this.products = [];
        document.querySelectorAll('.product').forEach(prod => {
            const btn = prod.querySelector('.add-to-cart');
            if (!btn) return;
            const id = btn.dataset.id;
            const name = btn.dataset.name;
            const price = parseFloat(btn.dataset.price);
            const stock = parseInt(btn.dataset.quantity) || 0;
            const img = prod.querySelector('img') ? prod.querySelector('img').getAttribute('src') : '';
            this.products.push({ id: String(id), name, price, stock, image: img });
        });

        this.saveProducts();
    }

    saveProducts() {
        localStorage.setItem('products', JSON.stringify(this.products));
    }

    initSocket() {
        try {
            this.socket = io();
            this.socket.on('connect', () => console.log('Socket conectado', this.socket.id));
            this.socket.on('product-added', (p) => {
                // Añadir o reemplazar
                const idx = this.products.findIndex(x => String(x.id) === String(p.id));
                if (idx === -1) this.products.unshift(p);
                else this.products[idx] = p;
                this.saveProducts();
                this.renderProducts();
                this.renderAdminList();
            });
            this.socket.on('product-updated', (p) => {
                const idx = this.products.findIndex(x => String(x.id) === String(p.id));
                if (idx !== -1) this.products[idx] = p;
                this.saveProducts();
                this.renderProducts();
                this.renderAdminList();
            });
            this.socket.on('product-deleted', (id) => {
                this.products = this.products.filter(x => String(x.id) !== String(id));
                this.saveProducts();
                this.renderProducts();
                this.renderAdminList();
            });
        } catch (e) {
            console.log('Socket.io no disponible', e);
        }
    }

    renderProducts() {
        const section = document.getElementById('productsSection');
        section.innerHTML = '';
        this.products.forEach(p => {
            const div = document.createElement('div');
            div.className = 'product';
            div.innerHTML = `
                <img src="${p.image}" alt="${p.name}">
                <div class="product-info">
                    <h3>${p.name}</h3>
                    <p class="price">$${p.price.toFixed(2)}</p>
                    <p class="stock">Disponible: <span class="stock-count">${p.stock}</span></p>
                    <button class="add-to-cart" data-id="${p.id}" data-name="${p.name}" data-price="${p.price}" data-quantity="${p.stock}">
                        <i class="fas fa-cart-plus"></i> Añadir al carrito
                    </button>
                </div>
            `;
            section.appendChild(div);
        });

        // Re-attach add-to-cart listeners
        document.querySelectorAll('.add-to-cart').forEach(button => {
            button.addEventListener('click', (e) => this.addToCart(e));
        });
    }

    setupEventListeners() {
        document.getElementById('cartIcon').addEventListener('click', () => this.openCart());
        document.querySelector('.close-cart').addEventListener('click', () => this.closeCart());
        document.getElementById('clearCart').addEventListener('click', () => this.clearCart());
        document.getElementById('checkoutBtn').addEventListener('click', () => this.openCheckout());
        document.getElementById('backToCart').addEventListener('click', () => this.backToCart());
        document.querySelector('.close-checkout').addEventListener('click', () => this.closeCheckout());
        document.getElementById('checkoutForm').addEventListener('submit', (e) => this.submitOrder(e));

        // Admin controls
        const adminBtn = document.getElementById('adminBtn');
        const adminLoginModal = document.getElementById('adminLoginModal');
        const adminPanelModal = document.getElementById('adminPanelModal');

        adminBtn.addEventListener('click', () => { adminLoginModal.style.display = 'flex'; });
        document.querySelector('.close-admin-login').addEventListener('click', () => { adminLoginModal.style.display = 'none'; });
        document.querySelector('.close-admin-panel').addEventListener('click', () => { adminPanelModal.style.display = 'none'; });

        document.getElementById('adminLoginSubmit').addEventListener('click', () => {
            const pass = document.getElementById('adminPassword').value;
            if (pass === this.ADMIN_PASSWORD) {
                adminLoginModal.style.display = 'none';
                this.openAdminPanel();
                document.getElementById('adminPassword').value = '';
            } else {
                this.showNotification('Contraseña incorrecta', 'error');
            }
        });

        // Admin add product
        document.getElementById('adminAddForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleAddProduct();
        });

        // Close modals by clicking fuera
        window.addEventListener('click', (e) => {
            if (e.target.classList && e.target.classList.contains('cart-modal')) this.closeCart();
            if (e.target.classList && e.target.classList.contains('checkout-modal')) this.closeCheckout();
            if (e.target.classList && e.target.classList.contains('admin-login-modal')) document.getElementById('adminLoginModal').style.display = 'none';
            if (e.target.classList && e.target.classList.contains('admin-panel-modal')) document.getElementById('adminPanelModal').style.display = 'none';
        });
    }

    findProduct(id) {
        return this.products.find(p => String(p.id) === String(id));
    }

    addToCart(e) {
        const button = e.currentTarget;
        const id = String(button.dataset.id);
        const product = this.findProduct(id);
        if (!product) {
            this.showNotification('Producto no encontrado', 'error');
            return;
        }

        const existing = this.cart.find(i => i.id === id);
        const currentQtyInCart = existing ? existing.quantity : 0;
        if (currentQtyInCart + 1 > product.stock) {
            this.showNotification('No hay suficiente stock disponible', 'warning');
            return;
        }

        if (existing) existing.quantity += 1;
        else this.cart.push({ id, name: product.name, price: product.price, quantity: 1 });

        this.saveCart();
        this.updateCartUI();
        this.showNotification(`${product.name} añadido al carrito`, 'success');
    }

    removeFromCart(productId) {
        this.cart = this.cart.filter(i => i.id !== productId);
        this.saveCart();
        this.updateCartUI();
    }

    updateQuantity(productId, quantity) {
        const item = this.cart.find(i => i.id === productId);
        const product = this.findProduct(productId);
        if (!item || !product) return;
        if (quantity <= 0) {
            this.removeFromCart(productId);
            return;
        }
        if (quantity > product.stock) {
            this.showNotification('Cantidad supera el stock disponible', 'warning');
            return;
        }
        item.quantity = quantity;
        this.saveCart();
        this.updateCartUI();
    }

    clearCart() {
        if (this.cart.length === 0) return;
        if (!confirm('¿Estás seguro de que quieres vaciar el carrito?')) return;
        this.cart = [];
        this.saveCart();
        this.updateCartUI();
        this.showNotification('Carrito vaciado', 'info');
    }

    saveCart() {
        localStorage.setItem('cart', JSON.stringify(this.cart));
    }

    updateCartUI() {
        const totalItems = this.cart.reduce((s, i) => s + i.quantity, 0);
        document.getElementById('cartCount').textContent = totalItems;

        const cartItemsContainer = document.getElementById('cartItems');
        const cartTotalElement = document.getElementById('cartTotal');

        if (this.cart.length === 0) {
            cartItemsContainer.innerHTML = '<p style="text-align:center;padding:20px;">Tu carrito está vacío</p>';
            cartTotalElement.textContent = '$0.00';
            return;
        }

        let itemsHTML = '';
        let total = 0;
        this.cart.forEach(item => {
            const itemTotal = item.price * item.quantity;
            total += itemTotal;
            itemsHTML += `
                <div class="cart-item">
                    <div class="cart-item-info">
                        <h4>${item.name}</h4>
                        <div class="cart-item-controls">
                            <button class="quantity-btn minus" data-id="${item.id}">-</button>
                            <span class="quantity">${item.quantity}</span>
                            <button class="quantity-btn plus" data-id="${item.id}">+</button>
                        </div>
                    </div>
                    <div class="cart-item-right">
                        <div class="cart-item-price">$${itemTotal.toFixed(2)}</div>
                        <button class="remove-item" data-id="${item.id}"><i class="fas fa-trash"></i></button>
                    </div>
                </div>
            `;
        });

        cartItemsContainer.innerHTML = itemsHTML;
        cartTotalElement.textContent = `$${total.toFixed(2)}`;

        cartItemsContainer.querySelectorAll('.quantity-btn.minus').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                const item = this.cart.find(i => i.id === id);
                if (item) this.updateQuantity(id, item.quantity - 1);
            });
        });
        cartItemsContainer.querySelectorAll('.quantity-btn.plus').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                const item = this.cart.find(i => i.id === id);
                if (item) this.updateQuantity(id, item.quantity + 1);
            });
        });
        cartItemsContainer.querySelectorAll('.remove-item').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                this.removeFromCart(id);
            });
        });
    }

    openCart() { document.getElementById('cartModal').style.display = 'flex'; }
    closeCart() { document.getElementById('cartModal').style.display = 'none'; }

    openCheckout() {
        if (this.cart.length === 0) {
            this.showNotification('Agrega productos al carrito primero', 'warning');
            return;
        }
        this.updateOrderSummary();
        document.getElementById('cartModal').style.display = 'none';
        document.getElementById('checkoutModal').style.display = 'flex';
    }

    closeCheckout() { document.getElementById('checkoutModal').style.display = 'none'; }
    backToCart() { document.getElementById('checkoutModal').style.display = 'none'; document.getElementById('cartModal').style.display = 'flex'; }

    updateOrderSummary() {
        const orderSummary = document.getElementById('orderSummary');
        const checkoutTotal = document.getElementById('checkoutTotal');
        let summaryHTML = '';
        let total = 0;
        this.cart.forEach(item => {
            const itTotal = item.price * item.quantity;
            total += itTotal;
            summaryHTML += `<div class="order-item"><span>${item.name} x${item.quantity}</span><span>$${itTotal.toFixed(2)}</span></div>`;
        });
        orderSummary.innerHTML = summaryHTML;
        checkoutTotal.textContent = `$${total.toFixed(2)}`;
    }

    submitOrder(e) {
        e.preventDefault();
        const name = document.getElementById('customerName').value.trim();
        const phone = document.getElementById('customerPhone').value.trim();
        const address = document.getElementById('customerAddress').value.trim();
        const notes = document.getElementById('customerNotes').value.trim();
        if (!name || !phone || !address) { this.showNotification('Completa los campos obligatorios', 'warning'); return; }

        // Verificar stock antes de enviar
        for (const item of this.cart) {
            const prod = this.findProduct(item.id);
            if (!prod || item.quantity > prod.stock) { this.showNotification('Stock insuficiente para algunos productos', 'error'); return; }
        }

        // Generar mensaje WhatsApp
        let message = `*NUEVO PEDIDO - Perfumería Doña Su*%0A%0A`;
        message += `*Cliente:* ${name}%0A`;
        message += `*Teléfono:* ${phone}%0A`;
        message += `*Dirección:* ${address}%0A`;
        if (notes) message += `*Notas:* ${notes}%0A`;
        message += `%0A*PRODUCTOS:*%0A`;
        let total = 0;
        this.cart.forEach(item => { const itTotal = item.price * item.quantity; total += itTotal; message += `• ${item.name} - ${item.quantity} x $${item.price} = $${itTotal.toFixed(2)}%0A`; });
        message += `%0A*TOTAL: $${total.toFixed(2)}*`;
        const phoneNumber = '1234567890'; // actualizar según sea necesario
        const whatsappURL = `https://wa.me/${phoneNumber}?text=${message}`;

        if (confirm('¿Listo para enviar su pedido por WhatsApp?')) {
            // Deduct stock
            this.cart.forEach(item => {
                const prod = this.findProduct(item.id);
                if (prod) prod.stock = Math.max(0, prod.stock - item.quantity);
            });
            this.saveProducts();

            // Limpiar carrito y UI
            this.cart = [];
            this.saveCart();
            this.updateCartUI();
            document.getElementById('checkoutForm').reset();

            window.open(whatsappURL, '_blank');
            this.closeCheckout();
            this.renderProducts();
            this.showNotification('¡Pedido enviado con éxito!', 'success');
        }
    }

    // Admin panel
    openAdminPanel() {
        const modal = document.getElementById('adminPanelModal');
        modal.style.display = 'flex';
        this.renderAdminList();
    }

    renderAdminList() {
        const container = document.getElementById('adminProductList');
        container.innerHTML = '';
        this.products.forEach(p => {
            const div = document.createElement('div');
            div.className = 'admin-product-row';
            div.innerHTML = `
                <img src="${p.image}" alt="${p.name}" class="admin-thumb">
                <input type="text" class="admin-name" data-id="${p.id}" value="${p.name}">
                <input type="number" class="admin-price" data-id="${p.id}" value="${p.price}" step="0.01">
                <input type="number" class="admin-stock" data-id="${p.id}" value="${p.stock}">
                <input type="file" class="admin-image" data-id="${p.id}" accept="image/*">
                <button class="admin-save" data-id="${p.id}">Guardar</button>
                <button class="admin-delete" data-id="${p.id}">Eliminar</button>
            `;
            container.appendChild(div);
        });

        container.querySelectorAll('.admin-save').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.dataset.id;
                await this.handleSaveProduct(id, e.currentTarget.closest('.admin-product-row'));
            });
        });
        container.querySelectorAll('.admin-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.currentTarget.dataset.id;
                if (confirm('Eliminar producto?')) {
                    this.products = this.products.filter(p => String(p.id) !== String(id));
                    this.saveProducts();
                    this.renderAdminList();
                    this.renderProducts();
                }
            });
        });
    }

    async handleSaveProduct(id, row) {
        const name = row.querySelector('.admin-name').value.trim();
        const price = parseFloat(row.querySelector('.admin-price').value);
        const stock = parseInt(row.querySelector('.admin-stock').value);
        const fileInput = row.querySelector('.admin-image');
        const prod = this.findProduct(id);
        if (!prod) return;
        prod.name = name || prod.name;
        prod.price = isNaN(price) ? prod.price : price;
        prod.stock = isNaN(stock) ? prod.stock : stock;
        if (fileInput && fileInput.files && fileInput.files[0]) {
            const dataUrl = await this.fileToDataURL(fileInput.files[0]);
            prod.image = dataUrl;
        }

        // Intentar actualizar en API si está disponible
        try {
            if (this.apiAvailable) {
                const res = await fetch(`/api/products/${prod.id}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(prod)
                });
                if (res.ok) {
                    const updated = await res.json();
                    const idx = this.products.findIndex(p => String(p.id) === String(updated.id));
                    if (idx !== -1) this.products[idx] = updated;
                } else {
                    throw new Error('API update failed');
                }
            } else {
                // fallback local
                const idx = this.products.findIndex(p => String(p.id) === String(prod.id));
                if (idx !== -1) this.products[idx] = prod;
            }
        } catch (e) {
            console.warn('No se pudo actualizar en API, usando local', e);
            const idx = this.products.findIndex(p => String(p.id) === String(prod.id));
            if (idx !== -1) this.products[idx] = prod;
        }

        this.saveProducts();
        this.renderAdminList();
        this.renderProducts();
        this.showNotification('Producto actualizado', 'success');
    }

    async handleAddProduct() {
        const name = document.getElementById('newName').value.trim();
        const price = parseFloat(document.getElementById('newPrice').value);
        const stock = parseInt(document.getElementById('newStock').value);
        const file = document.getElementById('newImage').files[0];
        if (!name || isNaN(price) || isNaN(stock)) { this.showNotification('Completa los datos del nuevo producto', 'warning'); return; }
        let image = '';
        if (file) image = await this.fileToDataURL(file);
        // Intentar agregar en la API
        try {
            if (this.apiAvailable) {
                const res = await fetch('/api/products', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ name, price, stock, image })
                });
                if (res.ok) {
                    const added = await res.json();
                    this.products.unshift(added);
                } else {
                    throw new Error('API POST failed');
                }
            } else {
                const id = Date.now().toString();
                this.products.unshift({ id, name, price, stock, image });
            }
        } catch (e) {
            console.warn('No se pudo añadir en API, usando local', e);
            const id = Date.now().toString();
            this.products.unshift({ id, name, price, stock, image });
        }

        this.saveProducts();
        document.getElementById('adminAddForm').reset();
        this.renderAdminList();
        this.renderProducts();
        this.showNotification('Producto agregado', 'success');
    }

    fileToDataURL(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    // Notificaciones simples
    showNotification(text, type = 'info') {
        const el = document.createElement('div');
        el.className = 'site-notification ' + type;
        el.textContent = text;
        Object.assign(el.style, { position: 'fixed', top: '20px', right: '20px', padding: '10px 14px', background: '#333', color: '#fff', borderRadius: '6px', zIndex: 99999 });
        if (type === 'success') el.style.background = 'rgba(37,168,0,0.95)';
        if (type === 'warning') el.style.background = 'rgba(255,193,7,0.95)';
        if (type === 'error') el.style.background = 'rgba(220,53,69,0.95)';
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 2500);
    }
}

// Inicializar cuando el DOM esté listo
window.addEventListener('DOMContentLoaded', () => {
    window.shoppingCart = new ShoppingCart();
});