const express = require("express");
const app = express();
const port = 3000;


app.use(express.json());

app.get("/health", (req, res) => {
    res.status(200).json({ status: "ok" });
})

app.post("/echo", (req, res) => {
    res.status(200).json({ received: req.body })
})

app.use((req, res) => {
    res.status(404).json({ error: "route not found" })

}
)

app.listen(port, () => {
    console.log(`server running on http;//localhost:${port}`)
}
)
