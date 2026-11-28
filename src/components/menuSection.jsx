import { useState } from "react";

const menus = [
    { id: 1, name: "Iced Coffee", category: "Minuman", price: 18000, image: "/images/iced-coffee.png" },
    { id: 2, name: "Chicken Rice", category: "Makanan", price: 25000, image: "/images/chicken-rice.png" },
    { id: 3, name: "French Fries", category: "Cemilan", price: 15000, image: "/images/fries.png" }
];

function MenuSection() {
    const [quantities, setQuantities] = useState({});
    const [selectedCategory, setSelectedCategory] = useState("Semua");
    const filteredMenus = selectedCategory === "Semua" ? menus : menus.filter(menu => menu.category === selectedCategory);

    function changeQuantity(id, amount) {
        setQuantities((prev) => ({
            ...prev,
            [id]: Math.max(0, (prev[id] || 0) + amount)
        }));
    }

    return (
        <section>
            <div className="menu-bar">
                <div className="menu-bar-title">
                    <h2>Menu</h2>   
                </div>

                <div className="menu-bar-categories">
                    {["Semua", "Makanan", "Minuman", "Cemilan"].map((category) => (
                        <button
                            key={category}
                            className={`category-button ${selectedCategory === category ? "active" : ""}`}
                            onClick={() => setSelectedCategory(category)}
                        >
                            {category}
                        </button>
                    ))}
                </div>
            </div>

            <div className="menu-section">
                {filteredMenus.map((menu) => (
                    <div className="menu-card" key={menu.id}>
                        <img src={menu.image} alt={menu.name} />
                        <h3>{menu.name}</h3>
                        <p>{menu.description}</p>
                        
                        <div className="menu-card-bottom">
                            <span>Rp {menu.price.toLocaleString('id-ID')}</span>

                            {quantities[menu.id] ? (
                                <div className="quantity-controls">
                                    <button onClick={() => changeQuantity(menu.id, -1)}>-</button>
                                    <span>{quantities[menu.id]}</span>
                                    <button onClick={() => changeQuantity(menu.id, 1)}>+</button>
                                </div>
                            ) : (
                                <button className="buy-button" onClick={() => changeQuantity(menu.id, 1)}>Beli</button>
                            )}
                        </div>
                    </div>
                ))}

            </div>
        </section>
    );
}

export default MenuSection;