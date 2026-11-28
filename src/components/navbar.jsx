import { useState } from "react";
import { Search, ShoppingBag, UserRound } from "lucide-react";

function Navbar({ imageLogo }) {
    const [ showSearch, setShowSearch ] = useState(false);
    return (
        <nav className="navbar">
            <div className="navbar-logo">
                <img src={imageLogo} alt="NanaKoe Logo" />
            </div>

            <div className="navbar-menu">
                <a href="/" className={window.location.pathname === '/' ? 'active' : ''}>Home</a>
                <a href="/myOrders" className={window.location.pathname === '/myOrders' ? 'active' : ''}>My Orders</a>
            </div>

            <div className="navbar-actions">
                <button
                    type="button"
                    className="search-button"
                    onClick={() => setShowSearch(!showSearch)}
                    aria-label="Search"
                >
                    <Search size={20} />
                </button>
                <a href="/cart" className="cart-button" aria-label="Cart">
                    <ShoppingBag size={19} />
                </a>
                <a href="/login" className="login-button">
                    <UserRound size={16} />
                    <span>Login</span>
                </a>
            </div>

            {showSearch && (
                <div className="search-container">
                    <input type="text" placeholder="Search..." />
                </div>
            )}
        </nav>
    );
}

export default Navbar;